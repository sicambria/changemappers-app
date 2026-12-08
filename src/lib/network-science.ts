/**
 * network-science.ts -- pure, DB-agnostic network-science analytics over the
 * umbrella-network adjacency (community->network `member_of`, network->network
 * `nests_under`; see `src/app/actions/graph.ts` and `src/types/graph.ts`).
 *
 * This module imports no prisma and performs no IO. It accepts an in-memory
 * adjacency (nodes + directed edges) and returns metrics, so both the graph
 * action and a future analytics action can feed it, and it is trivially
 * unit-testable against hand-computed graphs.
 *
 * Modeling contract (documented; textbook-standard):
 *  - Degree centrality is **directed** (in/out/total) over de-duplicated
 *    directed edges -- the umbrella edges carry direction.
 *  - Every other metric runs on the **symmetrized, de-duplicated, self-loop-free
 *    undirected graph** -- brokerage and reachability are undirected relational
 *    concepts over a membership hierarchy.
 *  - Betweenness: Brandes' algorithm (exact); accumulated dependency is halved
 *    (undirected double-counting) then normalized by `2/((n-1)(n-2))` -> [0,1].
 *  - Structural holes: Burt's constraint + Borgatti's unweighted effective size.
 *    Constraint is reported in native units (it legitimately exceeds 1); lower
 *    constraint = more brokerage. Only betweenness is normalized.
 *  - Fragmentation: Borgatti's F = 1 - Sum s_k(s_k-1) / (N(N-1)), the proportion of
 *    node pairs not mutually reachable, in [0,1].
 *
 * Edge/graph hygiene: endpoints not present in `nodes[]` are ignored (the node
 * universe is `nodes[]`); self-loops are dropped; both `a->b` and `b->a` collapse
 * to a single undirected tie. Isolated nodes in `nodes[]` are singleton
 * components (a node-universe choice by the caller, not a lib artifact).
 *
 * CALLER CONTRACT: the lib computes over WHATEVER adjacency it is handed and does
 * NOT filter by node/edge type. To analyze the umbrella subgraph, the caller must
 * pre-filter to NETWORK/COMMUNITY nodes and `member_of`/`nests_under` edges only
 * before calling -- passing the full heterogeneous `/graph` (users/events/causes/
 * archetypes + `member`/`hosts`/`embodies`/`focuses_on` edges) would compute
 * brokerage over a mixed-type graph, not the network layer.
 */

// ---------------------------------------------------------------------------
// Public types -- the load-bearing return-shape contract.
// Input types are a structural subset of GraphNode / GraphLink so a caller can
// pass those arrays directly; we deliberately do not import @/types/graph to
// keep this lib decoupled.
// ---------------------------------------------------------------------------

/** A node in the input adjacency. `id` must be unique across `nodes`. */
export interface NetworkAdjacencyNode {
    id: string;
}

/** A directed edge in the input adjacency. `type` is carried but unused here. */
export interface NetworkAdjacencyEdge {
    source: string;
    target: string;
    type?: string;
}

/** The in-memory adjacency the lib operates on. */
export interface NetworkAdjacencyInput {
    nodes: NetworkAdjacencyNode[];
    edges: NetworkAdjacencyEdge[];
}

/** Options for a network-science computation. */
export interface NetworkScienceOptions {
    /**
     * How many entries to return in `topBrokers` / `structuralHoleSpanners`.
     * Omit (or <= 0) to return all ranked entries.
     */
    topK?: number;
}

/** Directed degree centrality for a node. */
export interface DegreeCentrality {
    in: number;
    out: number;
    total: number;
}

/** Per-node metrics. Stable shape consumed un-reshaped by the deferred UI. */
export interface NodeMetrics {
    nodeId: string;
    degree: DegreeCentrality;
    /** Brandes betweenness, normalized to [0,1]. */
    betweenness: number;
    /** Burt's constraint (native units; may exceed 1). Lower = more brokerage. */
    constraint: number;
    /** Borgatti unweighted effective size of the ego network. */
    effectiveSize: number;
    /** degree.total (undirected) - effectiveSize: count of redundant contacts. */
    redundancy: number;
    /** Stable 0-based weakly-connected-component id. */
    componentId: number;
}

/** A ranked broker (by betweenness, desc). */
export interface BrokerScore {
    nodeId: string;
    betweenness: number;
    /** 1-based rank within the ranked list. */
    rank: number;
}

/** A ranked structural-hole spanner (by constraint, asc). */
export interface StructuralHoleSpanner {
    nodeId: string;
    constraint: number;
    effectiveSize: number;
    /** 1-based rank within the ranked list. */
    rank: number;
}

/** Graph-level summary + ranked candidate intervention points (data only). */
export interface NetworkScienceSummary {
    nodeCount: number;
    edgeCount: number;
    /** Weakly-connected components over the symmetrized graph. */
    componentCount: number;
    largestComponentSize: number;
    /** Borgatti fragmentation in [0,1]; 0 when < 2 nodes. */
    fragmentationScore: number;
    topBrokers: BrokerScore[];
    structuralHoleSpanners: StructuralHoleSpanner[];
}

/** The full result of a network-science computation. */
export interface NetworkScienceResult {
    nodes: NodeMetrics[];
    summary: NetworkScienceSummary;
}

// ---------------------------------------------------------------------------
// Internal compiled graph
// ---------------------------------------------------------------------------

interface CompiledGraph {
    /** index -> nodeId, in input order. */
    ids: string[];
    /** Symmetrized neighbor index sets (no self-loops, de-duplicated). */
    undirectedAdj: number[][];
    inDeg: number[];
    outDeg: number[];
    /** Count of unique, valid, non-self directed edges. */
    directedEdgeCount: number;
}

function compileGraph(input: NetworkAdjacencyInput): CompiledGraph {
    const ids: string[] = [];
    const indexOf = new Map<string, number>();
    for (const node of input.nodes) {
        if (!indexOf.has(node.id)) {
            indexOf.set(node.id, ids.length);
            ids.push(node.id);
        }
    }
    const n = ids.length;
    const neighborSets: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
    const inDeg = new Array<number>(n).fill(0);
    const outDeg = new Array<number>(n).fill(0);
    const seenDirected = new Set<string>();

    for (const edge of input.edges) {
        const s = indexOf.get(edge.source);
        const t = indexOf.get(edge.target);
        if (s === undefined || t === undefined || s === t) continue; // dangling or self-loop
        const key = `${s}|${t}`;
        if (seenDirected.has(key)) continue; // duplicate directed edge
        seenDirected.add(key);
        outDeg[s] += 1;
        inDeg[t] += 1;
        neighborSets[s].add(t);
        neighborSets[t].add(s);
    }

    return {
        ids,
        undirectedAdj: neighborSets.map(set => [...set]),
        inDeg,
        outDeg,
        directedEdgeCount: seenDirected.size,
    };
}

// ---------------------------------------------------------------------------
// Weakly-connected components (over the symmetrized graph)
// ---------------------------------------------------------------------------

function connectedComponents(g: CompiledGraph): number[] {
    const n = g.ids.length;
    const componentOf = new Array<number>(n).fill(-1);
    let nextComponent = 0;
    for (let start = 0; start < n; start += 1) {
        if (componentOf[start] !== -1) continue;
        const stack = [start];
        componentOf[start] = nextComponent;
        while (stack.length > 0) {
            const node = stack.pop() as number;
            for (const neighbor of g.undirectedAdj[node]) {
                if (componentOf[neighbor] === -1) {
                    componentOf[neighbor] = nextComponent;
                    stack.push(neighbor);
                }
            }
        }
        nextComponent += 1;
    }
    return componentOf;
}

// ---------------------------------------------------------------------------
// Betweenness -- Brandes' algorithm
// ---------------------------------------------------------------------------

interface BfsResult {
    stack: number[];
    predecessors: number[][];
    sigma: number[];
}

/** Single-source BFS producing the shortest-path DAG counts (Brandes phase 1). */
function bfsShortestPaths(g: CompiledGraph, source: number): BfsResult {
    const n = g.ids.length;
    const stack: number[] = [];
    const predecessors: number[][] = Array.from({ length: n }, () => []);
    const sigma = new Array<number>(n).fill(0);
    const dist = new Array<number>(n).fill(-1);
    sigma[source] = 1;
    dist[source] = 0;
    const queue = [source];
    let head = 0;
    while (head < queue.length) {
        const v = queue[head];
        head += 1;
        stack.push(v);
        for (const w of g.undirectedAdj[v]) {
            if (dist[w] < 0) {
                dist[w] = dist[v] + 1;
                queue.push(w);
            }
            if (dist[w] === dist[v] + 1) {
                sigma[w] += sigma[v];
                predecessors[w].push(v);
            }
        }
    }
    return { stack, predecessors, sigma };
}

/** Back-propagate dependencies into the running betweenness scores (phase 2). */
function accumulateDependency(bfs: BfsResult, source: number, betweenness: number[]): void {
    const delta = new Array<number>(betweenness.length).fill(0);
    for (let i = bfs.stack.length - 1; i >= 0; i -= 1) {
        const w = bfs.stack[i];
        for (const v of bfs.predecessors[w]) {
            delta[v] += (bfs.sigma[v] / bfs.sigma[w]) * (1 + delta[w]);
        }
        if (w !== source) {
            betweenness[w] += delta[w];
        }
    }
}

/** Normalized [0,1] betweenness for every node (0 when n < 3). */
function computeBetweenness(g: CompiledGraph): number[] {
    const n = g.ids.length;
    const betweenness = new Array<number>(n).fill(0);
    for (let source = 0; source < n; source += 1) {
        accumulateDependency(bfsShortestPaths(g, source), source, betweenness);
    }
    const denominator = (n - 1) * (n - 2);
    if (denominator <= 0) return betweenness.fill(0);
    // Halve for undirected double-counting, then normalize by 2/((n-1)(n-2)).
    const scale = 1 / denominator;
    return betweenness.map(value => value * scale);
}

// ---------------------------------------------------------------------------
// Structural holes -- Burt's constraint + Borgatti effective size
// ---------------------------------------------------------------------------

interface StructuralHoleMetrics {
    constraint: number[];
    effectiveSize: number[];
    redundancy: number[];
}

/** Marginal tie proportion p_ij for the unweighted symmetrized graph. */
function proportion(g: CompiledGraph, from: number, to: number): number {
    const degree = g.undirectedAdj[from].length;
    if (degree === 0) return 0;
    return g.undirectedAdj[from].includes(to) ? 1 / degree : 0;
}

/** Burt dyadic constraint contribution of neighbor j to node i. */
function dyadConstraint(g: CompiledGraph, i: number, j: number): number {
    let indirect = 0;
    for (const q of g.undirectedAdj[i]) {
        if (q === j) continue; // exclude q = j (q = i excluded: no self-loops)
        indirect += proportion(g, i, q) * proportion(g, q, j);
    }
    const pij = proportion(g, i, j);
    return (pij + indirect) ** 2;
}

/** Number of undirected ties among the neighbors of node i (Borgatti t_i). */
function tiesAmongNeighbors(g: CompiledGraph, i: number): number {
    const neighbors = g.undirectedAdj[i];
    const neighborSet = new Set(neighbors);
    let ties = 0;
    for (const a of neighbors) {
        for (const b of g.undirectedAdj[a]) {
            if (b > a && neighborSet.has(b)) ties += 1;
        }
    }
    return ties;
}

function computeStructuralHoles(g: CompiledGraph): StructuralHoleMetrics {
    const n = g.ids.length;
    const constraint = new Array<number>(n).fill(0);
    const effectiveSize = new Array<number>(n).fill(0);
    const redundancy = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        const degree = g.undirectedAdj[i].length;
        if (degree === 0) continue; // isolated -> constraint 0, effSize 0, redundancy 0
        let total = 0;
        for (const j of g.undirectedAdj[i]) {
            total += dyadConstraint(g, i, j);
        }
        constraint[i] = total;
        effectiveSize[i] = degree - (2 * tiesAmongNeighbors(g, i)) / degree;
        redundancy[i] = degree - effectiveSize[i];
    }
    return { constraint, effectiveSize, redundancy };
}

// ---------------------------------------------------------------------------
// Summary assembly + ranking
// ---------------------------------------------------------------------------

function fragmentationScore(componentSizes: number[], nodeCount: number): number {
    if (nodeCount < 2) return 0;
    let connectedPairs = 0;
    for (const size of componentSizes) {
        connectedPairs += size * (size - 1);
    }
    return 1 - connectedPairs / (nodeCount * (nodeCount - 1));
}

function componentSizesFrom(componentOf: number[], componentCount: number): number[] {
    const sizes = new Array<number>(componentCount).fill(0);
    for (const c of componentOf) sizes[c] += 1;
    return sizes;
}

function limit<T>(ranked: T[], topK?: number): T[] {
    return topK !== undefined && topK > 0 ? ranked.slice(0, topK) : ranked;
}

function rankBrokers(nodes: NodeMetrics[], topK?: number): BrokerScore[] {
    const ranked = [...nodes]
        .sort((a, b) => b.betweenness - a.betweenness || a.nodeId.localeCompare(b.nodeId))
        .map((node, index) => ({ nodeId: node.nodeId, betweenness: node.betweenness, rank: index + 1 }));
    return limit(ranked, topK);
}

function rankSpanners(nodes: NodeMetrics[], topK?: number): StructuralHoleSpanner[] {
    const ranked = nodes
        .filter(node => node.degree.total >= 2)
        .sort((a, b) => a.constraint - b.constraint
            || b.effectiveSize - a.effectiveSize
            || a.nodeId.localeCompare(b.nodeId))
        .map((node, index) => ({
            nodeId: node.nodeId,
            constraint: node.constraint,
            effectiveSize: node.effectiveSize,
            rank: index + 1,
        }));
    return limit(ranked, topK);
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Compute network-science metrics over an in-memory adjacency.
 *
 * Pure and deterministic: given the same input it returns byte-identical output
 * (ranked lists have stable `nodeId` tiebreaks). See the module header for the
 * modeling contract and normalization details.
 */
export function computeNetworkScience(
    input: NetworkAdjacencyInput,
    options: NetworkScienceOptions = {},
): NetworkScienceResult {
    const g = compileGraph(input);
    const n = g.ids.length;
    const componentOf = connectedComponents(g);
    const componentCount = componentOf.reduce((max, c) => Math.max(max, c + 1), 0);
    const componentSizes = componentSizesFrom(componentOf, componentCount);
    const betweenness = computeBetweenness(g);
    const holes = computeStructuralHoles(g);

    const nodes: NodeMetrics[] = g.ids.map((nodeId, i) => ({
        nodeId,
        degree: { in: g.inDeg[i], out: g.outDeg[i], total: g.undirectedAdj[i].length },
        betweenness: betweenness[i],
        constraint: holes.constraint[i],
        effectiveSize: holes.effectiveSize[i],
        redundancy: holes.redundancy[i],
        componentId: componentOf[i],
    }));

    return {
        nodes,
        summary: {
            nodeCount: n,
            edgeCount: g.directedEdgeCount,
            componentCount,
            largestComponentSize: componentSizes.reduce((max, size) => Math.max(max, size), 0),
            fragmentationScore: fragmentationScore(componentSizes, n),
            topBrokers: rankBrokers(nodes, options.topK),
            structuralHoleSpanners: rankSpanners(nodes, options.topK),
        },
    };
}
