import { Visibility } from '@/lib/prisma-shared';
import { normalizeFediverseSettings, type PublicProfileExposureSettings } from '@/lib/federation/settings';

export type ProfileExposureSettings = PublicProfileExposureSettings;

export function getProfileExposureSettings(rawSettings: unknown): ProfileExposureSettings {
  return normalizeFediverseSettings(rawSettings).publicProfile;
}

export function canExposeProfileField(
  settings: ProfileExposureSettings,
  field: keyof ProfileExposureSettings,
  privileged = false,
): boolean {
  return privileged || settings[field] === true;
}

export function canViewerOpenProfile(input: {
  targetUserId: string;
  targetProfileVisibility: string | null | undefined;
  viewerId?: string | null;
  isAdmin?: boolean;
  connectedUserIds?: ReadonlySet<string>;
}): boolean {
  const { targetUserId, targetProfileVisibility, viewerId, isAdmin, connectedUserIds } = input;
  if (isAdmin || viewerId === targetUserId) return true;
  if (targetProfileVisibility === Visibility.PUBLIC) return true;
  if (targetProfileVisibility === Visibility.REGISTERED) return Boolean(viewerId);
  if (targetProfileVisibility === Visibility.CONNECTIONS) {
    return Boolean(viewerId && connectedUserIds?.has(targetUserId));
  }
  return false;
}

export function splitProfileSkills<T extends { skill: string; skillType: string }>(
  skills: T[] | null | undefined,
  settings: ProfileExposureSettings,
  privileged = false,
): { skills: string[]; offers: string[]; needs: string[] } {
  const allSkills = skills ?? [];
  return {
    skills: canExposeProfileField(settings, 'showSkills', privileged)
      ? allSkills.filter((item) => item.skillType === 'EXPERIENCE').map((item) => item.skill)
      : [],
    offers: canExposeProfileField(settings, 'showOffers', privileged)
      ? allSkills.filter((item) => item.skillType === 'OFFERED').map((item) => item.skill)
      : [],
    needs: canExposeProfileField(settings, 'showNeeds', privileged)
      ? allSkills.filter((item) => item.skillType === 'SEEKING').map((item) => item.skill)
      : [],
  };
}

export function toVisibleStringArray(
  value: unknown,
  settings: ProfileExposureSettings,
  field: keyof ProfileExposureSettings,
  privileged = false,
): string[] {
  if (!canExposeProfileField(settings, field, privileged)) return [];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * Fields of a member card that a member can hide through
 * `federationSettings.publicProfile` (showAvatar / showArchetypes / showLocation / showBio / showCoverImage).
 */
export interface HideableCardFields {
  id?: string;
  profilePhoto?: string | null;
  archetypes?: string[] | null;
  city?: string | null;
  bio?: string | null;
  coverImage?: string | null;
  federationSettings?: unknown;
}

/** Card fields a member can hide: card key, the `publicProfile` flag that shows it, and a factory for the value left behind (fresh each call). */
const HIDEABLE_CARD_FIELDS: ReadonlyArray<readonly [keyof HideableCardFields, keyof ProfileExposureSettings, () => unknown]> = [
  ['profilePhoto', 'showAvatar', () => null],
  ['archetypes', 'showArchetypes', () => []],
  ['city', 'showLocation', () => null],
  ['bio', 'showBio', () => null],
  ['coverImage', 'showCoverImage', () => null],
];

/**
 * Returns a copy of a member card without `federationSettings`, with every
 * field the member chose to hide cleared (photo -> null, archetypes -> [],
 * city -> null, bio -> null, coverImage -> null). Only keys present on the input are touched. Null or
 * invalid settings fall back to the defaults (everything shown); a card whose query never selected
 * `federationSettings` hides every hideable field. Pass `viewerId` to leave the
 * viewer's own card untouched (only the internal settings are dropped).
 */
export function redactHiddenCardFields<T extends HideableCardFields>(
  user: T,
  viewerId?: string | null,
): Omit<T, 'federationSettings'> {
  const { federationSettings, ...rest } = user;
  // The viewer's own card keeps every field; only the internal settings are dropped.
  if (!(viewerId && user.id === viewerId)) hideUnexposedFields(rest, user, federationSettings);
  return rest;
}

function hideUnexposedFields(
  out: Record<string, unknown>,
  user: HideableCardFields,
  federationSettings: HideableCardFields['federationSettings'],
): void {
  // A card whose query never selected `federationSettings` (key absent, not merely null) fails
  // closed: every hideable field is hidden, so a forgotten select cannot leak. Admins and the
  // card owner get no bypass in card lists; profile pages decide that separately.
  const selected = 'federationSettings' in user;
  const settings = getProfileExposureSettings(federationSettings);
  for (const [key, flag, hide] of HIDEABLE_CARD_FIELDS) {
    if (key in out && !(selected && canExposeProfileField(settings, flag))) out[key] = hide();
  }
}
