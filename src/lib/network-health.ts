import prisma from '@/lib/prisma';
import { MIN_AGGREGATE_GROUP } from '@/lib/exposure-limits';
import { NETWORK_PROJECTION_COMMUNITY_WHERE } from '@/lib/network-access';

// Phase 2 — aggregate a network's member-community health into a single network-level view.
// Aggregation is a FLAT reduce over the network's DIRECT ACTIVE community members (the
// NetworkMembership adjacency, communityId set). Child-network member health is NOT recursed
// here — that structural traversal is reserved for Phase 4. A network-of-networks with only
// child members therefore aggregates to empty (documented limitation).

/** The subset of a CommunityHealthSnapshot the network aggregate reduces over. */
export interface MemberHealthSnapshot {
  communityId: string;
  totalActiveMembers: number;
  deliveringCount: number;
  buildingCount: number;
  betweenCount: number;
  reflectingCount: number;
  restingCount: number;
  alertTriggered: boolean;
}

export interface NetworkHealthAggregate {
  /** Count of DIRECT ACTIVE community members of the network. */
  memberCommunityCount: number;
  /** How many of those members have at least one health snapshot (the rest are skipped). */
  coveredCommunityCount: number;
  totalActiveMembers: number;
  deliveringCount: number;
  buildingCount: number;
  betweenCount: number;
  reflectingCount: number;
  restingCount: number;
  /** Member communities whose latest snapshot has alertTriggered = true. */
  alertingCommunityCount: number;
  /** Network-wide share of members in REFLECTING or RESTING (recovery capacity). */
  restingOrReflectingRatio: number;
  /** True when snapshots exist but every covered community is too small to publish. */
  suppressed: boolean;
}

/**
 * PURE reducer (DB-free, deterministic — the unit-test target). Sums one snapshot per member
 * community into a network-level aggregate. Communities with no snapshot are skipped by the
 * caller (they simply are not present in `snapshots`); `memberCommunityCount` is passed
 * separately so the covered-vs-total distinction survives the reduce.
 */
export function aggregateNetworkHealth(
  snapshots: readonly MemberHealthSnapshot[],
  memberCommunityCount: number,
): NetworkHealthAggregate {
  const agg = {
    totalActiveMembers: 0,
    deliveringCount: 0,
    buildingCount: 0,
    betweenCount: 0,
    reflectingCount: 0,
    restingCount: 0,
    alertingCommunityCount: 0,
  };
  // AUDIT-20261207-008: a small community is left out entirely, before summing, so its
  // members' states cannot be read directly or recovered by comparing two networks.
  const published = snapshots.filter((s) => s.totalActiveMembers >= MIN_AGGREGATE_GROUP);
  for (const s of published) {
    agg.totalActiveMembers += s.totalActiveMembers;
    agg.deliveringCount += s.deliveringCount;
    agg.buildingCount += s.buildingCount;
    agg.betweenCount += s.betweenCount;
    agg.reflectingCount += s.reflectingCount;
    agg.restingCount += s.restingCount;
    if (s.alertTriggered) agg.alertingCommunityCount += 1;
  }
  const restingOrReflecting = agg.reflectingCount + agg.restingCount;
  return {
    ...agg,
    memberCommunityCount,
    coveredCommunityCount: published.length,
    suppressed: published.length === 0 && snapshots.length > 0,
    restingOrReflectingRatio: agg.totalActiveMembers > 0 ? restingOrReflecting / agg.totalActiveMembers : 0,
  };
}

/** Fetch the latest CommunityHealthSnapshot per active member community of a network. */
async function fetchLatestMemberSnapshots(networkId: string): Promise<{ snapshots: MemberHealthSnapshot[]; memberCommunityCount: number }> {
  const memberships = await prisma.networkMembership.findMany({
    // Only live, approved, PUBLIC member communities feed the aggregate (AUDIT-20261103-018).
    where: { networkId, status: 'ACTIVE', communityId: { not: null }, community: { is: NETWORK_PROJECTION_COMMUNITY_WHERE } },
    select: { communityId: true },
  });
  const communityIds = [...new Set(memberships.map((m) => m.communityId).filter((id): id is string => id !== null))];
  const snapshots: MemberHealthSnapshot[] = [];
  for (const communityId of communityIds) {
    const latest = await prisma.communityHealthSnapshot.findFirst({
      where: { communityId },
      orderBy: { snapshotAt: 'desc' },
      select: {
        communityId: true,
        totalActiveMembers: true,
        deliveringCount: true,
        buildingCount: true,
        betweenCount: true,
        reflectingCount: true,
        restingCount: true,
        alertTriggered: true,
      },
    });
    if (latest) snapshots.push(latest);
  }
  return { snapshots, memberCommunityCount: communityIds.length };
}

/** Thin fetch wrapper: compute the live network health aggregate (read-only, no persistence). */
export async function computeNetworkHealthAggregate(networkId: string): Promise<NetworkHealthAggregate> {
  const { snapshots, memberCommunityCount } = await fetchLatestMemberSnapshots(networkId);
  return aggregateNetworkHealth(snapshots, memberCommunityCount);
}
