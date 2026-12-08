import { createHash } from 'node:crypto';
import { getSharedRedisClient } from '@/lib/rate-limit';
import type { MatchResult } from '@/app/actions/matchmaking';

// Recommendation-cache key design record:
// docs/perf/w11-recommendation-cache-key-matrix.md (K1–K6).
// Owning plan: docs/plans/done/2026-11/2026-06_IMPROVEMENT_recommendation-cache-layer.md
//
// Binding rule: cache correctness strictly dominates hit rate. The key
// fingerprints every seeker-side input that feeds eligibility or scoring, so a
// mutation automatically changes the key — stale entries become unreachable
// and expire via TTL. Explicit bust-on-write (invalidate + generation bump) is
// belt-and-braces memory hygiene on top, never the sole privacy mechanism.
// Candidate-side consent changes are closed by the global generation counter
// (K6): consent/eligibility writers bump it, so a candidate withdrawal
// invalidates every cached set that may contain them.
//
// Privacy notes:
// - Seeker ids are SHA-256-hashed in the keyspace (no raw user ids in Redis).
// - Payloads contain only data already visible to the seeker through
//   `getMatchmakingRecommendations` itself; entries expire after
//   RECOMMENDATION_CACHE_TTL_SECONDS. Upstash is already a project
//   subprocessor via rate limiting (no new vendor); confirm DPA coverage with
//   the operator before enabling against production data.
// - Any Redis error or absence → bypass (compute fresh). The cache layer never
//   throws and never blocks a page render.

export const RECOMMENDATION_CACHE_VERSION = 'v1';
export const RECOMMENDATION_CACHE_TTL_SECONDS = 300;
const KEY_PREFIX = 'cm:rec:';
const GENERATION_KEY = 'cm:rec:gen';

export interface RecommendationCachePayload {
    users: Record<string, MatchResult[]>;
    communities: MatchResult[];
    causes: MatchResult[];
}

interface StoredRecommendationEntry {
    gen: number | null;
    data: RecommendationCachePayload;
}

function sha256Hex(input: string): string {
    return createHash('sha256').update(input).digest('hex');
}

// Hash-feeding ordering: explicit UTF-16 code-unit comparator (identical to the
// default sort order), never localeCompare, so cache keys stay locale-independent.
function compareCodeUnits(a: string, b: string): number {
    if (a < b) return -1;
    return a > b ? 1 : 0;
}

function stableStringify(value: unknown): string {
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
    if (typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const keys = Object.keys(record).sort(compareCodeUnits);
        const pairs = keys.map((key) => JSON.stringify(key) + ':' + stableStringify(record[key]));
        return '{' + pairs.join(',') + '}';
    }
    return JSON.stringify(value) ?? 'null';
}

function sortedCopy(values: readonly string[]): string[] {
    return [...values].sort(compareCodeUnits);
}

export interface RecommendationCacheFingerprint {
    seekerId: string;
    declineAlgorithmicMatching: boolean | null;
    allowSensitiveMatching: boolean | null;
    specialCategoryConsentWithdrawnAt: string | null;
    availability: string | null | undefined;
    availabilityMode: string | null | undefined;
    functionsUpdatedAt: string | null;
    /** Every scoring input from the seeker context (minus rawUser), arrays sorted. */
    scoringInputs: {
        level: number;
        archetypes: string[];
        languages: string[];
        focusMode: string | null | undefined;
        skillsOffered: string[];
        skillsLearning: string[];
        energising: string[];
        needs: string[];
        rdgActive: string[];
        rdgInterested: string[];
        causeIds: string[];
        protectionNeeds: string[];
        city: string | null | undefined;
        country: string | null | undefined;
    };
    rejectedCandidateIds: string[];
    connectedUserIds: string[];
}

export function normalizeRecommendationFingerprint(
    input: RecommendationCacheFingerprint,
): Omit<RecommendationCacheFingerprint, 'seekerId'> & { seekerId: string } {
    const s = input.scoringInputs;
    return {
        seekerId: input.seekerId,
        declineAlgorithmicMatching: input.declineAlgorithmicMatching ?? null,
        allowSensitiveMatching: input.allowSensitiveMatching ?? null,
        specialCategoryConsentWithdrawnAt: input.specialCategoryConsentWithdrawnAt ?? null,
        availability: input.availability ?? null,
        availabilityMode: input.availabilityMode ?? null,
        functionsUpdatedAt: input.functionsUpdatedAt ?? null,
        scoringInputs: {
            level: s.level,
            archetypes: sortedCopy(s.archetypes),
            languages: sortedCopy(s.languages),
            focusMode: s.focusMode ?? null,
            skillsOffered: sortedCopy(s.skillsOffered),
            skillsLearning: sortedCopy(s.skillsLearning),
            energising: sortedCopy(s.energising),
            needs: sortedCopy(s.needs),
            rdgActive: sortedCopy(s.rdgActive),
            rdgInterested: sortedCopy(s.rdgInterested),
            causeIds: sortedCopy(s.causeIds),
            protectionNeeds: sortedCopy(s.protectionNeeds),
            city: s.city ?? null,
            country: s.country ?? null,
        },
        rejectedCandidateIds: sortedCopy([...new Set(input.rejectedCandidateIds.filter((id) => id != null))]),
        connectedUserIds: sortedCopy([...new Set(input.connectedUserIds)]),
    };
}

/**
 * Pure key derivation, adjacent to the input-selection code by contract: the
 * caller builds the fingerprint from the same seeker row + context that feeds
 * eligibility (`isMatchableMemberAccount`) and scoring (`scoreUsers`,
 * `scoreCommunities`, `scoreCauses`). Eligibility-only fields
 * (processingRestricted, isSuspended, deletion, trust-baseline photo/bio) are
 * deliberately NOT key material — the eligibility gate in
 * `getMatchmakingRecommendations` precedes every cache read, so ineligible
 * seekers never reach the cache.
 */
export function buildRecommendationCacheKey(input: RecommendationCacheFingerprint): string {
    const normalized = normalizeRecommendationFingerprint(input);
    const seekerHash = sha256Hex(normalized.seekerId).slice(0, 32);
    const { seekerId: _seekerId, ...keyMaterial } = normalized;
    const fingerprintHash = sha256Hex(
        stableStringify({ v: RECOMMENDATION_CACHE_VERSION, ...keyMaterial }),
    ).slice(0, 32);
    return `${KEY_PREFIX}${seekerHash}:${fingerprintHash}`;
}

export function isRecommendationCacheEnabled(): boolean {
    if (process.env.RECOMMENDATION_CACHE_DISABLED === '1') return false;
    // Deterministic-by-default test harness: unit/integration runs never touch
    // a live Redis unless the operator explicitly opts in.
    if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') return false;
    return true;
}

// Minimal structural client surface. Method syntax (not property syntax) so the
// real Upstash client stays assignable under method bivariance, while hand
// mocks in tests only need plain async functions returning `unknown`.
export interface RecommendationCacheClient {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown, opts?: { ex: number }): Promise<unknown>;
    scan(cursor: number | string, opts?: { match: string; count: number }): Promise<[unknown, string[]]>;
    del(...keys: string[]): Promise<unknown>;
    incr(key: string): Promise<unknown>;
}

type RedisLike = RecommendationCacheClient;

function resolveClient(explicit?: RedisLike | null): RedisLike | null {
    if (explicit !== undefined) return explicit;
    try {
        return getSharedRedisClient();
    } catch {
        // The rate-limit module may be partially mocked in tests (missing the
        // new export) or fail to load: degrade to bypass, never throw.
        return null;
    }
}

function bufferToText(raw: unknown): string | null {
    return Buffer.isBuffer(raw) ? raw.toString('utf8') : null;
}

export async function getRecommendationGeneration(client?: RedisLike | null): Promise<number | null> {
    const redis = resolveClient(client);
    if (!redis) return null;
    try {
        const raw: unknown = await redis.get(GENERATION_KEY);
        if (raw === null || raw === undefined) return null;
        if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
        const text = typeof raw === 'string' ? raw : bufferToText(raw);
        if (text === null) return null;
        const parsed = Number.parseInt(text, 10);
        return Number.isFinite(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

/** Best-effort global invalidation for candidate-side consent/eligibility changes. Never throws. */
export async function bumpRecommendationGeneration(client?: RedisLike | null): Promise<void> {
    const redis = resolveClient(client);
    if (!redis) return;
    try {
        await redis.incr(GENERATION_KEY);
    } catch {
        // Bypass-only: a failed bump degrades to TTL-bounded staleness.
    }
}

export async function getCachedRecommendations(
    key: string,
    client?: RedisLike | null,
): Promise<StoredRecommendationEntry | null> {
    const redis = resolveClient(client);
    if (!redis) return null;
    try {
        const raw: unknown = await redis.get(key);
        if (!raw || typeof raw !== 'object' || !('data' in raw)) return null;
        return raw as StoredRecommendationEntry;
    } catch {
        return null;
    }
}

export async function setCachedRecommendations(
    key: string,
    entry: StoredRecommendationEntry,
    client?: RedisLike | null,
): Promise<void> {
    const redis = resolveClient(client);
    if (!redis) return;
    try {
        await redis.set(key, entry, { ex: RECOMMENDATION_CACHE_TTL_SECONDS });
    } catch {
        // Bypass-only: a failed store just means the next read recomputes.
    }
}

/**
 * Delete every cached entry for one seeker (SCAN looped to cursor completion).
 * Best-effort memory hygiene — correctness never depends on it because the
 * fingerprint key changes on mutation. Never throws. Returns keys deleted.
 */
export async function invalidateSeekerRecommendations(
    seekerId: string,
    client?: RedisLike | null,
): Promise<number> {
    const redis = resolveClient(client);
    if (!redis) return 0;
    try {
        const pattern = `${KEY_PREFIX}${sha256Hex(seekerId).slice(0, 32)}:*`;
        let cursor = 0;
        let deleted = 0;
        // Iteration cap: a corrupt cursor (NaN) must not spin forever inside
        // an awaited bust. 1000 iterations × 100 keys already exceeds any
        // realistic per-seeker entry count (one entry per distinct fingerprint).
        for (let iterations = 0; iterations < 1000; iterations++) {
            const [nextCursor, keys] = await redis.scan(cursor, { match: pattern, count: 100 });
            if (typeof nextCursor === 'string') {
                cursor = Number.parseInt(nextCursor, 10);
            } else if (typeof nextCursor === 'number') {
                cursor = nextCursor;
            } else {
                cursor = Number.NaN;
            }
            if (keys.length > 0) {
                const removed: unknown = await redis.del(...keys);
                deleted += typeof removed === 'number' ? removed : 0;
            }
            if (cursor === 0 || !Number.isFinite(cursor)) break;
        }
        return deleted;
    } catch {
        return 0;
    }
}

/**
 * Cache-aside orchestration: fingerprint-keyed lookup with generation check,
 * falling back to `compute` on miss. Returns the payload and whether it came
 * from the cache. Never throws — any failure degrades to a fresh compute.
 */
export async function getOrComputeRecommendations(
    fingerprint: RecommendationCacheFingerprint,
    compute: () => Promise<RecommendationCachePayload>,
    client?: RedisLike | null,
): Promise<{ data: RecommendationCachePayload; hit: boolean }> {
    const key = buildRecommendationCacheKey(fingerprint);
    const cached = await getCachedRecommendations(key, client);
    // Read once, before any computation: a bump that lands while `compute`
    // runs must leave the stored stamp older than the live counter, so the
    // next request recomputes instead of trusting a result that may predate
    // the consent change.
    let generation: number | null | undefined;
    if (cached) {
        // Generation check closes candidate-side consent staleness: a
        // consent/eligibility writer bumps the generation, so a hit stored
        // under an older generation recomputes instead of serving.
        // A generation-read failure degrades to a miss (safe direction).
        generation = await getRecommendationGeneration(client);
        if (generation === cached.gen) {
            return { data: cached.data, hit: true };
        }
    }
    if (generation === undefined) generation = await getRecommendationGeneration(client);

    const data = await compute();
    await setCachedRecommendations(key, { gen: generation, data }, client);
    return { data, hit: false };
}

/**
 * One-liner for mutation writers: drop the seeker's own entries AND bump the
 * global generation (covers candidate-side consent staleness). Awaits
 * completion so bust ordering is guaranteed; never throws.
 */
export async function bustRecommendationCacheForUser(
    seekerId: string,
    client?: RedisLike | null,
): Promise<void> {
    await invalidateSeekerRecommendations(seekerId, client);
    await bumpRecommendationGeneration(client);
}
