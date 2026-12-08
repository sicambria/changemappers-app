import prisma from '@/lib/prisma';
import { NETWORK_PROJECTION_MEMBERSHIP_WHERE } from '@/lib/network-access';
import {
  computeNetworkScience,
  type NetworkAdjacencyEdge,
  type NetworkAdjacencyInput,
  type NetworkScienceResult,
} from '@/lib/network-science';

// Phase 4 — UI-facing wiring for the pure `network-science.ts` lib. This module builds the
// network-scoped adjacency (one network + its member orgs + nested child networks + THEIR
// memberships, recursively) from `NetworkMembership` ACTIVE rows, then hands it to
// `computeNetworkScience`. Mirrors the pure-reducer / thin-fetch-wrapper split in
// `src/lib/network-health.ts` so the graph-building logic is unit-testable without prisma.
//
// Node id / edge direction convention matches `buildNetworkNodesAndLinks` in
// `src/app/actions/graph.ts` exactly (`net-<id>` / `comm-<id>` ids; `member_of`:
// community -> network; `nests_under`: child network -> parent network) so results here are
// directly comparable to what `/graph` renders for the same data.

/** One ACTIVE membership row of a network, resolved to display names for the label map. */
export interface NetworkMembershipEdgeInput {
  communityId: string | null;
  childNetworkId: string | null;
  communityName?: string | null;
  childNetworkName?: string | null;
}

export interface NetworkSubgraphInput {
  rootId: string;
  rootName: string;
  /** ACTIVE membership rows keyed by the network id they belong to. */
  membershipsByNetwork: Map<string, NetworkMembershipEdgeInput[]>;
}

export interface NetworkSubgraph {
  adjacency: NetworkAdjacencyInput;
  /** nodeId ("net-<id>" | "comm-<id>") -> display name. */
  labels: Map<string, string>;
}

const MAX_NETWORKS = 500;

interface SubgraphAccumulator {
  labels: Map<string, string>;
  edges: NetworkAdjacencyEdge[];
  nodeIds: Set<string>;
}

/** Applies one membership row (community OR child-network) to the accumulator, enqueuing an
 * unvisited child network for the BFS. Extracted from `buildNetworkSubgraph` to keep its
 * cognitive complexity low. */
function applyMembershipEdge(
  acc: SubgraphAccumulator,
  currentNodeId: string,
  membership: NetworkMembershipEdgeInput,
  queue: string[],
  visitedNetworks: Set<string>,
): void {
  if (membership.communityId) {
    const commNodeId = `comm-${membership.communityId}`;
    acc.nodeIds.add(commNodeId);
    if (membership.communityName) acc.labels.set(commNodeId, membership.communityName);
    acc.edges.push({ source: commNodeId, target: currentNodeId, type: 'member_of' });
    return;
  }
  if (!membership.childNetworkId) return;
  const childNodeId = `net-${membership.childNetworkId}`;
  acc.nodeIds.add(childNodeId);
  if (membership.childNetworkName) acc.labels.set(childNodeId, membership.childNetworkName);
  acc.edges.push({ source: childNodeId, target: currentNodeId, type: 'nests_under' });
  if (!visitedNetworks.has(membership.childNetworkId)) {
    visitedNetworks.add(membership.childNetworkId);
    queue.push(membership.childNetworkId);
  }
}

/**
 * PURE (DB-free, deterministic — the unit-test target). BFS over the pre-fetched
 * membership map starting at `rootId`, collecting every reachable community/child-network
 * node and the `member_of`/`nests_under` edges that connect them.
 */
export function buildNetworkSubgraph(input: NetworkSubgraphInput): NetworkSubgraph {
  const rootNodeId = `net-${input.rootId}`;
  const acc: SubgraphAccumulator = {
    labels: new Map([[rootNodeId, input.rootName]]),
    edges: [],
    nodeIds: new Set([rootNodeId]),
  };

  const visitedNetworks = new Set<string>([input.rootId]);
  const queue: string[] = [input.rootId];

  while (queue.length > 0) {
    const currentId = queue.shift() as string;
    const currentNodeId = `net-${currentId}`;
    const memberships = input.membershipsByNetwork.get(currentId) ?? [];
    for (const m of memberships) {
      applyMembershipEdge(acc, currentNodeId, m, queue, visitedNetworks);
    }
  }

  return {
    adjacency: { nodes: [...acc.nodeIds].map((id) => ({ id })), edges: acc.edges },
    labels: acc.labels,
  };
}

/** Fetch ACTIVE memberships for one network id (direct only), resolved to names. */
async function fetchActiveMemberships(networkId: string): Promise<NetworkMembershipEdgeInput[]> {
  const rows = await prisma.networkMembership.findMany({
    // Exclude deleted/unapproved/private related entities (AUDIT-20261103-018).
    where: { networkId, ...NETWORK_PROJECTION_MEMBERSHIP_WHERE },
    select: {
      communityId: true,
      childNetworkId: true,
      community: { select: { name: true } },
      childNetwork: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    communityId: r.communityId,
    childNetworkId: r.childNetworkId,
    communityName: r.community?.name,
    childNetworkName: r.childNetwork?.name,
  }));
}

/**
 * Thin fetch wrapper: BFS over `NetworkMembership` ACTIVE rows starting at `rootId`,
 * following `childNetworkId` edges, capped at `MAX_NETWORKS` to bound pathological fan-out
 * (a truncated view, not a crash, for a runaway network-of-networks).
 */
async function fetchMembershipsByNetwork(rootId: string): Promise<Map<string, NetworkMembershipEdgeInput[]>> {
  const map = new Map<string, NetworkMembershipEdgeInput[]>();
  const visited = new Set<string>([rootId]);
  const queue: string[] = [rootId];

  while (queue.length > 0 && visited.size <= MAX_NETWORKS) {
    const currentId = queue.shift() as string;
    const rows = await fetchActiveMemberships(currentId);
    map.set(currentId, rows);
    for (const row of rows) {
      if (row.childNetworkId && !visited.has(row.childNetworkId)) {
        visited.add(row.childNetworkId);
        queue.push(row.childNetworkId);
      }
    }
  }
  return map;
}

/** UI-only plain-language bucket over `fragmentationScore` — NOT a `network-science.ts` output. */
export function fragmentationLabel(score: number): 'cohesive' | 'moderate' | 'fragmented' {
  if (score <= 0.15) return 'cohesive';
  if (score <= 0.5) return 'moderate';
  return 'fragmented';
}

export interface RankedBrokerView {
  nodeId: string;
  name: string;
  betweenness: number;
  rank: number;
}

export interface RankedSpannerView {
  nodeId: string;
  name: string;
  constraint: number;
  effectiveSize: number;
  rank: number;
}

export interface RankedNodeView {
  nodeId: string;
  name: string;
  degreeTotal: number;
  betweenness: number;
}

/** The shaped, serializable data the Analytics tab panel renders. */
export interface NetworkAnalyticsView {
  nodeCount: number;
  edgeCount: number;
  componentCount: number;
  fragmentationScore: number;
  fragmentationLabel: ReturnType<typeof fragmentationLabel>;
  topBrokers: RankedBrokerView[];
  structuralHoleSpanners: RankedSpannerView[];
  topNodes: RankedNodeView[];
}

/**
 * PURE (DB-free, deterministic — the unit-test target). Resolves node ids to display names
 * and shapes a `NetworkScienceResult` into the view the panel component renders.
 */
export function toNetworkAnalyticsView(
  result: NetworkScienceResult,
  labels: Record<string, string>,
  topNodesCount = 10,
): NetworkAnalyticsView {
  const nameOf = (id: string) => labels[id] ?? id;
  const topBrokers = result.summary.topBrokers.map((b) => ({ ...b, name: nameOf(b.nodeId) }));
  const structuralHoleSpanners = result.summary.structuralHoleSpanners.map((s) => ({ ...s, name: nameOf(s.nodeId) }));
  const topNodes = [...result.nodes]
    .sort((a, b) => b.betweenness - a.betweenness || b.degree.total - a.degree.total || a.nodeId.localeCompare(b.nodeId))
    .slice(0, topNodesCount)
    .map((n) => ({ nodeId: n.nodeId, name: nameOf(n.nodeId), degreeTotal: n.degree.total, betweenness: n.betweenness }));

  return {
    nodeCount: result.summary.nodeCount,
    edgeCount: result.summary.edgeCount,
    componentCount: result.summary.componentCount,
    fragmentationScore: result.summary.fragmentationScore,
    fragmentationLabel: fragmentationLabel(result.summary.fragmentationScore),
    topBrokers,
    structuralHoleSpanners,
    topNodes,
  };
}

/** Thin async composition: fetch -> build adjacency -> compute -> shape. The page's one call site. */
export async function computeNetworkAnalyticsView(
  networkId: string,
  networkName: string,
  topK = 10,
): Promise<NetworkAnalyticsView> {
  const membershipsByNetwork = await fetchMembershipsByNetwork(networkId);
  const { adjacency, labels } = buildNetworkSubgraph({ rootId: networkId, rootName: networkName, membershipsByNetwork });
  const science = computeNetworkScience(adjacency, { topK });
  return toNetworkAnalyticsView(science, Object.fromEntries(labels), topK);
}
