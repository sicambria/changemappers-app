export const USER_SEARCH_ABUSE_LIMITS = {
  minQueryLength: 2,
  maxQueryLength: 200,
  maxPage: 10,
  maxPageSize: 50,
  maxBroadSearchPage: 1,
  exposedTotalLimit: 100,
} as const;

type UserSearchSignalInput = {
  query?: string;
  archetypes?: readonly string[];
  city?: string;
  radiusKm?: number;
  values?: readonly string[];
  interests?: readonly string[];
  skillsOffered?: readonly string[];
  supportNeeded?: readonly string[];
  rdgs?: readonly string[];
  causes?: readonly string[];
  languages?: readonly string[];
  availableOnly?: boolean;
  changemakerLevel?: string;
  verificationLevel?: string;
};

export function emptyStringToUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }

  return value;
}

const SIGNAL_LIST_KEYS = [
    'archetypes',
    'values',
    'interests',
    'skillsOffered',
    'supportNeeded',
    'rdgs',
    'causes',
    'languages',
] as const;

export function hasUserSearchSignal(input: UserSearchSignalInput): boolean {
    if (input.query?.trim()) return true;
    if (input.city?.trim()) return true;
    if (input.radiusKm != null) return true;
    if (input.availableOnly === true) return true;
    if (input.changemakerLevel) return true;
    if (input.verificationLevel) return true;
    return SIGNAL_LIST_KEYS.some((key) => (input[key]?.length ?? 0) > 0);
}

export function capExposedUserSearchTotal(total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }

  return Math.min(Math.trunc(total), USER_SEARCH_ABUSE_LIMITS.exposedTotalLimit);
}
