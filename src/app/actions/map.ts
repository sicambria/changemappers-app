'use server';
import { prisma, EventType, IssueStatus, LocationPrecision, ModerationStatus, Visibility, type Prisma } from '@/lib/prisma';
import { unstable_cache } from 'next/cache';
import { canExposeProfileField, getProfileExposureSettings, splitProfileSkills, toVisibleStringArray } from '@/lib/profile-exposure';
import { getPublicMemberWhereInput } from '@/lib/public-member-eligibility';
import { isRecentlyActive } from '@/lib/user-activity';
import { getCurrentUserData } from '@/lib/get-current-user';
import { getBlockedUserIds } from '@/lib/blocking';
import { withSpan } from '@/lib/otel/tracing';
import { getCountryCentroid } from '@/lib/country-centroids';
import { entityImageUrl } from '@/lib/entity-image';

export type MapEntity = {
  id: string;
  type: 'individual' | 'community' | 'event' | 'issue' | 'signal';
  latitude: number;
  longitude: number;
  name: string;
  avatar?: string | null;
  description?: string;
  tags?: string[];
  communityType?: string;
  eventType?: string;
  changemakeLevel?: string;
  archetypes?: string[];
  rdgAreas?: string[];
  availabilityDetails?: unknown;
  skills?: string[];
  offers?: string[];
  needs?: string[];
  values?: string[];
  issueCategory?: string;
  issueSeverity?: string;
  signalDomain?: string;
  signalConfidence?: string;
  signalNovelty?: string;
  isRecentlyActive?: boolean;
};

type Coordinate = {
  latitude: number;
  longitude: number;
};

function roundCoordinate(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

function normalizeMapPrecision(precision: LocationPrecision): LocationPrecision {
  return precision === LocationPrecision.REGION ? LocationPrecision.COUNTRY : precision;
}

function degradeCoordinates(
  latitude: number,
  longitude: number,
  precision: LocationPrecision,
): Coordinate {
  const normalizedPrecision = normalizeMapPrecision(precision);

  if (normalizedPrecision === LocationPrecision.EXACT) {
    return { latitude, longitude };
  }

  if (normalizedPrecision === LocationPrecision.CITY) {
    return {
      latitude: roundCoordinate(latitude, 2),
      longitude: roundCoordinate(longitude, 2),
    };
  }

  return {
    latitude: roundCoordinate(latitude, 0),
    longitude: roundCoordinate(longitude, 0),
  };
}

function resolveUserCoordinates(user: {
  latitude: number | null;
  longitude: number | null;
  country: string | null;
  locationPrecision: LocationPrecision;
}, audience: MapAudience): Coordinate | null {
  const centroid = getCountryCentroid(user.country);
  const shouldUseCountry = audience === 'public' || normalizeMapPrecision(user.locationPrecision) === LocationPrecision.COUNTRY;

  if (shouldUseCountry && centroid) {
    return centroid;
  }

  // Fail closed: the anonymous map is country-only. If no country centroid can be
  // produced (missing/unsupported country), never fall through to CITY/EXACT
  // coordinates — omit the location instead (AUDIT-20261103-015).
  if (audience === 'public') {
    return null;
  }

  if (user.latitude == null || user.longitude == null) {
    return centroid;
  }

  return degradeCoordinates(user.latitude, user.longitude, user.locationPrecision);
}

// Raw fetch — never call directly, always use the cached wrapper below
type MapAudience = 'public' | 'registered';

function getUserMapVisibilityWhere(audience: MapAudience): Prisma.UserWhereInput {
  const registeredAudience = audience === 'registered';

  return {
    OR: [
      { latitude: { not: null }, longitude: { not: null } },
      { country: { not: null } },
    ],
    profileVisibility: registeredAudience ? { in: [Visibility.PUBLIC, Visibility.REGISTERED] } : Visibility.PUBLIC,
    locationVisibility: registeredAudience ? { in: [Visibility.PUBLIC, Visibility.REGISTERED] } : Visibility.PUBLIC,
    showOnMap: true,
  };
}

// Shared map-visibility predicates — one builder per entity shape mirroring
// getUserMapVisibilityWhere, so the Problem-1 divergence class (hand-written
// inline clauses drifting apart) fails closed at the where-capture tests below.
// (SocialIssue and WeakSignal share one predicate: identical clauses, S4144.)
// The map is a broadcast surface: soft-deleted rows never appear, and the cached
// set only carries PUBLIC (+REGISTERED for signed-in viewers) rows.
function getCommunityMapVisibilityWhere(audience: MapAudience): Prisma.CommunityWhereInput {
  return {
    latitude: { not: null },
    longitude: { not: null },
    // Never announce soft-deleted or CONNECTIONS/PRIVATE communities (mirror
    // proximity.ts / the user query above). REGISTERED only for signed-in
    // viewers; PUBLIC-only for the anonymous map.
    deletedAt: null,
    moderationStatus: 'APPROVED',
    visibility: audience === 'registered'
      ? { in: [Visibility.PUBLIC, Visibility.REGISTERED] }
      : Visibility.PUBLIC,
  };
}

function getEventMapVisibilityWhere(): Prisma.EventWhereInput {
  return {
    latitude: { not: null },
    longitude: { not: null },
    status: 'UPCOMING',
    // The map is a cached, viewer-independent broadcast surface served to anonymous
    // visitors — only PUBLIC + APPROVED + non-deleted events may be minted onto it.
    // COMMUNITY needs per-viewer membership (uncacheable) and PRIVATE must never appear;
    // both are excluded here, mirroring eventVisibleToViewer (event.ts) for the
    // least-privileged viewer and the sibling community query above.
    deletedAt: null,
    type: EventType.PUBLIC,
    moderationStatus: ModerationStatus.APPROVED,
  };
}

// Per-viewer COMMUNITY variant: same APPROVED + UPCOMING + non-deleted shape as the
// cached PUBLIC query, but COMMUNITY-typed and scoped to the viewer's ACTIVE
// memberships (admins skip the membership filter, mirroring the eventVisibleToViewer
// admin bypass). PRIVATE is never minted on any path.
function getCommunityEventMapVisibilityWhere(communityIds?: string[]): Prisma.EventWhereInput {
  return {
    ...getEventMapVisibilityWhere(),
    type: EventType.COMMUNITY,
    ...(communityIds ? { communityId: { in: communityIds } } : {}),
  };
}

const PUBLISHED_VERIFIED_STATUSES: IssueStatus[] = [IssueStatus.PUBLISHED, IssueStatus.VERIFIED];

// Single shared predicate for the localizable + published map rows (S4144):
// SocialIssue and WeakSignal carry the same five clauses over IssueStatus, so
// one intersection-typed builder serves both call sites with no any-cast.
function getLocalizablePublishedWhere(): Prisma.SocialIssueWhereInput & Prisma.WeakSignalWhereInput {
  return {
    latitude: { not: null },
    longitude: { not: null },
    isLocalizable: true,
    status: { in: PUBLISHED_VERIFIED_STATUSES },
    deletedAt: null,
  };
}

type MapEventRow = {
  id: string;
  latitude: number | null;
  longitude: number | null;
  title: string;
  coverImage: string | null;
  description: string | null;
  type: string | null;
  category: string | null;
};

// Single mapping for cached and per-viewer event rows — one shape, no divergence.
function toEventMapEntities(events: MapEventRow[]): MapEntity[] {
  return events.map((e) => ({
    id: e.id,
    type: 'event' as const,
    latitude: e.latitude!,
    longitude: e.longitude!,
    name: e.title,
    avatar: e.coverImage ? entityImageUrl('event-cover', e.id) : undefined,
    description: e.description || undefined,
    eventType: e.type ? e.type : undefined,
    tags: e.category ? [e.category] : [],
  }));
}

async function getMapEntitiesRaw(audience: MapAudience): Promise<MapEntity[]> {
  const [users, communities, events, issues, signals] = await Promise.all([
    prisma.user.findMany({
      where: getPublicMemberWhereInput(getUserMapVisibilityWhere(audience)),
      take: 500,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        country: true,
        displayName: true,
        federationSettings: true,
        locationPrecision: true,
        name: true,
        profilePhoto: true,
        bio: true,
        changemakeLevel: true,
        archetypes: true,
        rdgAreas: true,
        availabilityDetails: true,
        interests: { select: { interest: true } },
        skills: { select: { skill: true, skillType: true } },
        values: { select: { value: true } },
        lastActiveAt: true,
      },
    }),
    prisma.community.findMany({
      where: getCommunityMapVisibilityWhere(audience),
      take: 300,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        name: true,
        coverImage: true,
        description: true,
        type: true,
        focusAreas: { select: { focusArea: true } },
      },
    }),
    prisma.event.findMany({
      where: getEventMapVisibilityWhere(),
      take: 200,
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        title: true,
        coverImage: true,
        description: true,
        type: true,
        category: true,
      },
    }),
    prisma.socialIssue.findMany({
      where: getLocalizablePublishedWhere(),
      take: 200,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        title: true,
        description: true,
        category: true,
        severity: true,
        tags: true,
      },
    }),
    prisma.weakSignal.findMany({
      where: getLocalizablePublishedWhere(),
      take: 200,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        title: true,
        description: true,
        domain: true,
        confidence: true,
        novelty: true,
        tags: true,
      },
    }),
  ]);

  const userEntities: MapEntity[] = users.flatMap((u) => {
    const coordinates = resolveUserCoordinates(u, audience);
    if (!coordinates) return [];

    if (audience === 'public') {
      return [{
        id: u.id,
        type: 'individual' as const,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        name: u.displayName || u.name,
      }];
    }

    const publicProfile = getProfileExposureSettings(u.federationSettings);
    const { skills, offers, needs } = splitProfileSkills(u.skills, publicProfile);
    const values = canExposeProfileField(publicProfile, 'showValues') ? u.values?.map((v: { value: string }) => v.value) || [] : [];
    const interests = canExposeProfileField(publicProfile, 'showInterests') ? u.interests?.map((i: { interest: string }) => i.interest) || [] : [];

    return [{
      id: u.id,
      type: 'individual' as const,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      name: u.displayName || u.name,
      // AUDIT-20260613-012: never inline base64 image bytes in list payloads —
      // ship a lazily-fetched, HTTP-cached image URL instead.
      avatar: publicProfile.showAvatar && u.profilePhoto ? entityImageUrl('user-avatar', u.id) : undefined,
      description: publicProfile.showBio ? u.bio || undefined : undefined,
      changemakeLevel: canExposeProfileField(publicProfile, 'showChangemakerLevel') ? u.changemakeLevel || undefined : undefined,
      archetypes: toVisibleStringArray(u.archetypes, publicProfile, 'showArchetypes'),
      rdgAreas: toVisibleStringArray(u.rdgAreas, publicProfile, 'showRdgAreas'),
      availabilityDetails: canExposeProfileField(publicProfile, 'showIntentions') ? u.availabilityDetails ?? undefined : undefined,
      skills,
      offers,
      needs,
      values,
      tags: [...interests, ...skills, ...offers, ...needs],
      isRecentlyActive: isRecentlyActive(u.lastActiveAt),
    }];
  });

  const communityEntities: MapEntity[] = communities.map((c) => ({
    id: c.id,
    type: 'community',
    latitude: c.latitude!,
    longitude: c.longitude!,
    name: c.name,
    avatar: c.coverImage ? entityImageUrl('community-cover', c.id) : undefined,
    description: c.description || undefined,
    communityType: c.type ? String(c.type) : undefined,
    tags: c.focusAreas?.map((f: { focusArea: string }) => f.focusArea) || [],
  }));

  const eventEntities: MapEntity[] = toEventMapEntities(events);

  const issueEntities: MapEntity[] = issues.map((i) => ({
    id: i.id,
    type: 'issue',
    latitude: i.latitude!,
    longitude: i.longitude!,
    name: i.title,
    description: i.description || undefined,
    tags: i.tags,
    issueCategory: String(i.category),
    issueSeverity: String(i.severity),
  }));

  const signalEntities: MapEntity[] = signals.map((s) => ({
    id: s.id,
    type: 'signal' as const,
    latitude: s.latitude!,
    longitude: s.longitude!,
    name: s.title,
    description: s.description || undefined,
    tags: s.tags,
    signalDomain: String(s.domain),
    signalConfidence: String(s.confidence),
    signalNovelty: String(s.novelty),
  }));

  return [...userEntities, ...communityEntities, ...eventEntities, ...issueEntities, ...signalEntities];
}

// Cached version — 5 minute TTL, tag-based invalidation
// The first call hits the DB; every subsequent call within 5 min is instant.
// This prevents /home and /map from hanging when the Prisma proxy is slow.
// NOTE: exported as a proper async function (not a const) per ACTIVE_DEV_RULES —
// 'use server' files must only export async functions, never bare consts.
const _cachedPublicMapEntities = unstable_cache(
    () => getMapEntitiesRaw('public'),
    ['map-entities', 'public'],
    { revalidate: 300, tags: ['map', 'signals'] }
);

const _cachedRegisteredMapEntities = unstable_cache(
    () => getMapEntitiesRaw('registered'),
    ['map-entities', 'registered'],
    { revalidate: 300, tags: ['map', 'signals'] }
);

export async function getMapEntities(): Promise<MapEntity[]> {
    return withSpan('action:getMapEntities', async () => {
    const userResult = await getCurrentUserData();
    if (userResult.success && userResult.data?.user) {
        const viewer = userResult.data.user;
        const entities = await _cachedRegisteredMapEntities();
        // The cached set is viewer-independent; drop symmetrically-blocked individuals
        // for this viewer post-cache (anonymous viewers have no blocks).
        const blocked = await getBlockedUserIds(viewer.id);
        const visible = blocked.size === 0
            ? entities
            : entities.filter((entity) => entity.type !== 'individual' || !blocked.has(entity.id));
        // Per-viewer COMMUNITY restoration (deferred in the map-event-visibility RCA):
        // ACTIVE members — and admins — additionally see APPROVED + UPCOMING +
        // non-deleted COMMUNITY events in their communities. Non-cached by
        // construction (per-viewer, like the block filter above); the anonymous
        // set stays byte-identical and PRIVATE is never minted.
        const memberEvents = await getViewerCommunityMapEvents(viewer.id, viewer.isAdmin ?? false);
        return [...visible, ...memberEvents];
    }

    return _cachedPublicMapEntities();
    });
}

// Per-viewer COMMUNITY fetch — membership rule mirrors isActiveCommunityMember
// (event.ts): an ACTIVE communityMember row; admins skip the filter, mirroring
// the eventVisibleToViewer admin bypass. Same take/order/select shape as the
// cached event query, mapped through the shared toEventMapEntities shape.
// Bound matches the largest cached map take (users, 500): the set is one
// viewer's own ACTIVE memberships, so a generous constant preserves semantics
// for every realistic cardinality while keeping the query bounded.
const MAX_VIEWER_COMMUNITY_MEMBERSHIPS = 500;
async function getViewerCommunityMapEvents(viewerId: string, isAdmin: boolean): Promise<MapEntity[]> {
    let communityIds: string[] | undefined;
    if (!isAdmin) {
        const memberships = await prisma.communityMember.findMany({
            where: { userId: viewerId, status: 'ACTIVE' },
            take: MAX_VIEWER_COMMUNITY_MEMBERSHIPS,
            select: { communityId: true },
        });
        if (memberships.length === 0) return [];
        communityIds = memberships.map((m) => m.communityId);
    }
    const events = await prisma.event.findMany({
        where: getCommunityEventMapVisibilityWhere(communityIds),
        take: 200,
        orderBy: { startDate: 'asc' },
        select: {
            id: true,
            latitude: true,
            longitude: true,
            title: true,
            coverImage: true,
            description: true,
            type: true,
            category: true,
        },
    });
    return toEventMapEntities(events);
}
