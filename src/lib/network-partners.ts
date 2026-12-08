import prisma from '@/lib/prisma';
import { MIN_AGGREGATE_GROUP } from '@/lib/exposure-limits';
import { canExposeProfileField, getProfileExposureSettings } from '@/lib/profile-exposure';
import { NETWORK_PROJECTION_COMMUNITY_WHERE } from '@/lib/network-access';
import type { ContributionType, NetworkType } from '@/lib/prisma';

// Phase 3 (MVP) — cross-network partner discovery. Rolls up each network's member needs/offers,
// then ranks OTHER networks whose aggregated offers complement this network's aggregated needs
// (and vice-versa). Read-only: no mutation, no schema change.
//
// Data-model fact: ContributionOffer/ContributionRequest attach to a User, NOT a Community
// (prisma/schema.prisma:490,511). So "a network's needs/offers" is proxied by the personal
// contributions of the ACTIVE members of its ACTIVE member communities:
//   Network -> NetworkMembership(ACTIVE, communityId) -> Community
//           -> CommunityMember(ACTIVE) -> User -> ContributionOffer/Request.
//
// Mirrors the pure-reducer / thin-fetch-wrapper split in `src/lib/network-analytics.ts` so the
// aggregation + scoring is unit-testable without prisma, and reuses the exchange-strength
// counting pattern from `src/lib/matching.ts:44-52` (count matched *volume*, not categories).

/** How many candidate networks to consider (bounds cross-network aggregation cost). */
const MAX_CANDIDATE_NETWORKS = 300;
/** Score weighting: each coverage direction, plus a bidirectional bonus. */
const WEIGHT_INBOUND = 40;
const WEIGHT_OUTBOUND = 40;
const WEIGHT_MUTUAL = 20;

/** Contribution counts keyed by type (only present types are set). */
export type TypeCount = Partial<Record<ContributionType, number>>;

/** A network's aggregated needs/offers, summed over its deduped member users. */
export interface NetworkContribTally {
  offers: TypeCount;
  requests: TypeCount;
}

/** One (networkId, userId) member edge; a user in two member orgs of one network appears twice. */
export interface NetworkMemberUserRow {
  networkId: string;
  userId: string;
}

/** A single user's own contribution tallies (deduped once per network by the reducer). */
export interface UserContribTally {
  offers: TypeCount;
  requests: TypeCount;
}

/** A matched contribution type + the volume backing the match. */
export interface PartnerContributionMatch {
  type: ContributionType;
  count: number;
}

/** A ranked partner suggestion (plain-serializable — safe to cross the server->client boundary). */
export interface PartnerSuggestion {
  networkId: string;
  name: string;
  networkType: NetworkType;
  score: number;
  /** Types they OFFER that we NEED ("how they can help us"). */
  matchedOffers: PartnerContributionMatch[];
  /** Types they NEED that we OFFER ("how we can help them"). */
  matchedNeeds: PartnerContributionMatch[];
}

/** The shaped, serializable data the Partners tab panel renders. */
export interface NetworkPartnersView {
  self: {
    offers: PartnerContributionMatch[];
    requests: PartnerContributionMatch[];
  };
  suggestions: PartnerSuggestion[];
  facets: {
    networkTypes: NetworkType[];
    contributionTypes: ContributionType[];
  };
}

interface ScoredMatch {
  score: number;
  matchedVolume: number;
  matchedOffers: PartnerContributionMatch[];
  matchedNeeds: PartnerContributionMatch[];
}

// ─────────────────────────────────────────
// PURE — the unit-test targets (DB-free, deterministic)
// ─────────────────────────────────────────

function addTally(target: TypeCount, source: TypeCount): void {
  for (const [type, count] of Object.entries(source) as [ContributionType, number][]) {
    target[type] = (target[type] ?? 0) + count;
  }
}

/**
 * PURE. Sums each member user's contribution tallies into their network's tally, deduping a
 * user across multiple member communities of the SAME network (counted once). A user who is a
 * member of two DIFFERENT networks correctly counts toward both.
 */
export function tallyNetworkContributions(
  memberRows: NetworkMemberUserRow[],
  userTallies: Record<string, UserContribTally>,
): Record<string, NetworkContribTally> {
  const result: Record<string, NetworkContribTally> = {};
  const countedByNetwork = new Map<string, Set<string>>();

  for (const { networkId, userId } of memberRows) {
    let counted = countedByNetwork.get(networkId);
    if (!counted) {
      counted = new Set<string>();
      countedByNetwork.set(networkId, counted);
    }
    if (counted.has(userId)) continue;
    counted.add(userId);

    const userTally = userTallies[userId];
    if (!userTally) continue;
    const net = (result[networkId] ??= { offers: {}, requests: {} });
    addTally(net.offers, userTally.offers);
    addTally(net.requests, userTally.requests);
  }
  return result;
}

/**
 * PURE. Fraction of `needs` volume covered by `offers`, plus the matched types (with the
 * SUPPLY count that backs each match). Reuses the matched-volume counting idea from
 * `src/lib/matching.ts:44-52` — coverage of volume, not a coarse category count, so scoring
 * discriminates on the 4-value ContributionType enum instead of collapsing to ties.
 */
function directionalCoverage(needs: TypeCount, offers: TypeCount): { coverage: number; matched: PartnerContributionMatch[] } {
  let needVolume = 0;
  let coveredVolume = 0;
  const matched: PartnerContributionMatch[] = [];
  for (const [type, count] of Object.entries(needs) as [ContributionType, number][]) {
    if (!count) continue;
    needVolume += count;
    const supply = offers[type] ?? 0;
    coveredVolume += Math.min(supply, count);
    if (supply > 0) matched.push({ type, count: supply });
  }
  return { coverage: needVolume > 0 ? coveredVolume / needVolume : 0, matched };
}

/**
 * PURE. Scores a candidate network as a partner for `self`: how much of our needs their offers
 * cover (inbound) + how much of their needs our offers cover (outbound) + a bonus when the
 * partnership is mutual. Returns null when there is no complementarity at all (score 0).
 */
export function scorePartner(self: NetworkContribTally, candidate: NetworkContribTally): ScoredMatch | null {
  const inbound = directionalCoverage(self.requests, candidate.offers);
  const outbound = directionalCoverage(candidate.requests, self.offers);
  const mutual = inbound.matched.length > 0 && outbound.matched.length > 0 ? 1 : 0;
  const score = Math.round(WEIGHT_INBOUND * inbound.coverage + WEIGHT_OUTBOUND * outbound.coverage + WEIGHT_MUTUAL * mutual);
  if (score === 0) return null;

  const matchedVolume =
    inbound.matched.reduce((sum, m) => sum + m.count, 0) + outbound.matched.reduce((sum, m) => sum + m.count, 0);
  return { score, matchedVolume, matchedOffers: inbound.matched, matchedNeeds: outbound.matched };
}

interface CandidateNetwork {
  networkId: string;
  name: string;
  networkType: NetworkType;
  tally: NetworkContribTally;
}

/**
 * PURE. Scores every candidate against `self` and ranks by score desc, then matched volume desc,
 * then name asc (stable, deterministic). Non-complementary candidates are dropped.
 */
export function rankPartnerSuggestions(self: NetworkContribTally, candidates: CandidateNetwork[]): PartnerSuggestion[] {
  const scored: PartnerSuggestion[] = [];
  for (const candidate of candidates) {
    const match = scorePartner(self, candidate.tally);
    if (!match) continue;
    scored.push({
      networkId: candidate.networkId,
      name: candidate.name,
      networkType: candidate.networkType,
      score: match.score,
      matchedOffers: match.matchedOffers,
      matchedNeeds: match.matchedNeeds,
    });
  }
  scored.sort((a, b) => b.score - a.score || matchedVolumeOf(b) - matchedVolumeOf(a) || a.name.localeCompare(b.name));
  return scored;
}

function matchedVolumeOf(s: PartnerSuggestion): number {
  return s.matchedOffers.reduce((sum, m) => sum + m.count, 0) + s.matchedNeeds.reduce((sum, m) => sum + m.count, 0);
}

/** PURE. Flattens a tally to a count-desc array for the "our aggregate needs/offers" summary. */
function tallyToMatches(tally: TypeCount): PartnerContributionMatch[] {
  return (Object.entries(tally) as [ContributionType, number][])
    .filter(([, count]) => count > 0)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/** PURE. Shapes the ranked suggestions + self summary into the serializable view (facets derived). */
export function buildPartnersView(self: NetworkContribTally, suggestions: PartnerSuggestion[]): NetworkPartnersView {
  const networkTypes = [...new Set(suggestions.map((s) => s.networkType))].sort((a, b) => a.localeCompare(b));
  const contributionTypes = [
    ...new Set(suggestions.flatMap((s) => [...s.matchedOffers, ...s.matchedNeeds].map((m) => m.type))),
  ].sort((a, b) => a.localeCompare(b));
  return {
    self: { offers: tallyToMatches(self.offers), requests: tallyToMatches(self.requests) },
    suggestions,
    facets: { networkTypes, contributionTypes },
  };
}

// ─────────────────────────────────────────
// FETCH — thin prisma wrappers (server-only)
// ─────────────────────────────────────────

/** Candidate networks (public, approved, live) plus the current one, capped. */
async function fetchCandidateNetworks(networkId: string): Promise<Map<string, { name: string; type: NetworkType }>> {
  const rows = await prisma.network.findMany({
    where: {
      deletedAt: null,
      moderationStatus: 'APPROVED',
      visibility: 'PUBLIC',
    },
    select: { id: true, name: true, type: true },
    take: MAX_CANDIDATE_NETWORKS,
  });
  const byId = new Map(rows.map((r) => [r.id, { name: r.name, type: r.type }]));
  if (!byId.has(networkId)) {
    // The current network may be private/unapproved but we still need its OWN tally to score from.
    const self = await prisma.network.findFirst({ where: { id: networkId, deletedAt: null }, select: { name: true, type: true } });
    if (self) byId.set(networkId, self);
  }
  return byId;
}

/** ACTIVE community-member edges of the given networks, resolved to (networkId, userId) rows. */
async function fetchMemberUserRows(networkIds: string[]): Promise<(NetworkMemberUserRow & { communityId: string })[]> {
  const memberships = await prisma.networkMembership.findMany({
    where: { networkId: { in: networkIds }, status: 'ACTIVE', communityId: { not: null }, community: { is: NETWORK_PROJECTION_COMMUNITY_WHERE } },
    select: { networkId: true, communityId: true },
  });
  const communityIds = [...new Set(memberships.map((m) => m.communityId as string))];
  if (communityIds.length === 0) return [];

  const members = await prisma.communityMember.findMany({
    where: { communityId: { in: communityIds }, status: 'ACTIVE' },
    select: { communityId: true, userId: true },
  });
  const usersByCommunity = new Map<string, string[]>();
  for (const m of members) {
    const list = usersByCommunity.get(m.communityId) ?? [];
    list.push(m.userId);
    usersByCommunity.set(m.communityId, list);
  }

  const rows: (NetworkMemberUserRow & { communityId: string })[] = [];
  for (const membership of memberships) {
    for (const userId of usersByCommunity.get(membership.communityId as string) ?? []) {
      rows.push({ networkId: membership.networkId, communityId: membership.communityId as string, userId });
    }
  }
  return rows;
}

/** Per-user contribution tallies (non-archived offers / non-withdrawn requests), grouped by type. */
async function fetchUserTallies(userIds: string[]): Promise<Record<string, UserContribTally>> {
  // Single return (not an early-exit + tail return of the same var) so the invariant-return
  // analysis (Sonar S3516 / eslint sonarjs/no-invariant-returns) does not flag the mutated
  // accumulator. The empty-guard still short-circuits the DB round-trips.
  const tallies: Record<string, UserContribTally> = {};
  if (userIds.length > 0) {
    const ensure = (id: string): UserContribTally => (tallies[id] ??= { offers: {}, requests: {} });

    const [owners, offers, requests] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, federationSettings: true } }),
      prisma.contributionOffer.groupBy({
        by: ['offererId', 'type'],
        where: { offererId: { in: userIds }, isArchived: false },
        _count: { _all: true },
      }),
      prisma.contributionRequest.groupBy({
        by: ['requesterId', 'type'],
        where: { requesterId: { in: userIds }, isWithdrawn: false },
        _count: { _all: true },
      }),
    ]);

    // AUDIT-20261207-008: a member who hides offers or needs on the profile is not counted here either.
    const exposure = new Map(owners.map((o) => [o.id, getProfileExposureSettings(o.federationSettings)]));
    const allows = (id: string, field: 'showOffers' | 'showNeeds') => {
      const settings = exposure.get(id);
      return settings !== undefined && canExposeProfileField(settings, field);
    };
    for (const row of offers) if (allows(row.offererId, 'showOffers')) ensure(row.offererId).offers[row.type] = row._count._all;
    for (const row of requests) if (allows(row.requesterId, 'showNeeds')) ensure(row.requesterId).requests[row.type] = row._count._all;
  }
  return tallies;
}

// ─────────────────────────────────────────
// COMPOSE — the lazy island's one call site (`getNetworkPartnersViewAction`)
// ─────────────────────────────────────────

/**
 * PURE. Keeps member rows only for communities with enough contributing members (AUDIT-20261207-008),
 * so that no one person's offer or need can be read from a network's totals.
 */
export function withoutSmallGroups<T extends { communityId: string; userId: string }>(
  rows: T[],
  userTallies: Record<string, UserContribTally>,
): T[] {
  const contributors = new Map<string, Set<string>>();
  for (const { communityId, userId } of rows) {
    if (!userTallies[userId]) continue;
    contributors.set(communityId, (contributors.get(communityId) ?? new Set<string>()).add(userId));
  }
  return rows.filter((row) => (contributors.get(row.communityId)?.size ?? 0) >= MIN_AGGREGATE_GROUP);
}

/**
 * Thin async composition: fetch candidate networks + their member users' contributions ->
 * build per-network tallies -> score every OTHER network against this one -> shape the view.
 * Candidate networks are already filtered to public/approved/live and exclude the current one.
 * Reached only when the user opens the Partners tab (lazy island), never as eager per-page compute.
 */
export async function computeNetworkPartnersView(networkId: string, networkName: string): Promise<NetworkPartnersView> {
  const networksById = await fetchCandidateNetworks(networkId);
  const networkIds = [...networksById.keys()];

  const memberRows = await fetchMemberUserRows(networkIds);
  const userIds = [...new Set(memberRows.map((r) => r.userId))];
  const userTallies = await fetchUserTallies(userIds);

  const talliesByNetwork = tallyNetworkContributions(withoutSmallGroups(memberRows, userTallies), userTallies);
  const self = talliesByNetwork[networkId] ?? { offers: {}, requests: {} };

  const candidates: CandidateNetwork[] = networkIds
    .filter((id) => id !== networkId)
    .map((id) => ({
      networkId: id,
      name: networksById.get(id)?.name ?? networkName,
      networkType: networksById.get(id)!.type,
      tally: talliesByNetwork[id] ?? { offers: {}, requests: {} },
    }));

  const suggestions = rankPartnerSuggestions(self, candidates);
  return buildPartnersView(self, suggestions);
}
