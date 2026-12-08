// Pure geometry for the umbrella-networks geo overlay (Phase 5): where each network is pinned
// (footprint centroid) and which `member_of` / `nests_under` edges are drawn over the map.
// No React / Leaflet imports so it is unit-testable and safe in any bundle.

export type OverlayEdgeKind = 'member_of' | 'nests_under';

export interface OverlayMember {
    communityId: string | null;
    childNetworkId: string | null;
    community: { latitude: number | null; longitude: number | null } | null;
}

export interface OverlayNetwork {
    id: string;
    name: string;
    type: string;
    latitude: number | null;
    longitude: number | null;
    /** Total active members for display; the (filtered) memberships list may be shorter. */
    memberCount?: number;
    memberships: OverlayMember[];
}

export interface LatLng {
    lat: number;
    lng: number;
}

export interface OverlayEdge {
    id: string;
    kind: OverlayEdgeKind;
    from: LatLng;
    to: LatLng;
}

export interface PixelPoint {
    x: number;
    y: number;
}

export interface OverlayNode extends PixelPoint {
    id: string;
    name: string;
    type: string;
    memberCount: number;
    /** False when the pin falls outside the container: the button is culled, edges are not. */
    inView: boolean;
}

export interface OverlaySegment {
    id: string;
    kind: OverlayEdgeKind;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

function isCoord(lat: number | null | undefined, lng: number | null | undefined): lat is number {
    return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng);
}

function mean(points: LatLng[]): LatLng | null {
    if (points.length === 0) return null;
    let lat = 0;
    let lng = 0;
    for (const p of points) {
        lat += p.lat;
        lng += p.lng;
    }
    return { lat: lat / points.length, lng: lng / points.length };
}

function communityPoints(network: OverlayNetwork): LatLng[] {
    const points: LatLng[] = [];
    for (const m of network.memberships) {
        const c = m.community;
        if (m.communityId && c && isCoord(c.latitude, c.longitude)) {
            points.push({ lat: c.latitude, lng: c.longitude as number });
        }
    }
    return points;
}

function directAnchor(n: OverlayNetwork): LatLng | null {
    if (isCoord(n.latitude, n.longitude)) return { lat: n.latitude, lng: n.longitude as number };
    return mean(communityPoints(n));
}

function childMeanAnchor(n: OverlayNetwork, ids: Set<string>, anchors: Map<string, LatLng>): LatLng | null {
    const points: LatLng[] = [];
    for (const m of n.memberships) {
        const anchor = m.childNetworkId && ids.has(m.childNetworkId) ? anchors.get(m.childNetworkId) : undefined;
        if (anchor) points.push(anchor);
    }
    return mean(points);
}

/**
 * Footprint centroid per network. Pass 1: own coordinates, else the mean of located member
 * communities. Pass 2: still-unanchored networks take the mean of anchored child networks that
 * are in the directory set, iterated to a fixed point (bounded by the network count, so a
 * membership cycle can never loop). Networks that cannot be located get no anchor.
 */
export function resolveNetworkAnchors(networks: OverlayNetwork[]): Map<string, LatLng> {
    const anchors = new Map<string, LatLng>();
    const ids = new Set(networks.map((n) => n.id));
    for (const n of networks) {
        const anchor = directAnchor(n);
        if (anchor) anchors.set(n.id, anchor);
    }
    for (const _round of networks) {
        let changed = false;
        for (const n of networks) {
            if (anchors.has(n.id)) continue;
            const anchor = childMeanAnchor(n, ids, anchors);
            if (anchor) {
                anchors.set(n.id, anchor);
                changed = true;
            }
        }
        if (!changed) break;
    }
    return anchors;
}

/** Edges between located endpoints only; self-edges and duplicates are dropped, never guessed. */
export function buildOverlayEdges(networks: OverlayNetwork[], anchors: Map<string, LatLng>): OverlayEdge[] {
    const edges = new Map<string, OverlayEdge>();
    for (const n of networks) {
        const to = anchors.get(n.id);
        if (!to) continue;
        for (const m of n.memberships) {
            if (m.communityId && m.community && isCoord(m.community.latitude, m.community.longitude)) {
                const id = `member_of:${m.communityId}:${n.id}`;
                const from = { lat: m.community.latitude, lng: m.community.longitude as number };
                edges.set(id, { id, kind: 'member_of', from, to });
            } else if (m.childNetworkId && m.childNetworkId !== n.id) {
                const from = anchors.get(m.childNetworkId);
                if (!from) continue;
                const id = `nests_under:${m.childNetworkId}:${n.id}`;
                edges.set(id, { id, kind: 'nests_under', from, to });
            }
        }
    }
    return [...edges.values()];
}

function within(p: PixelPoint, size: { width: number; height: number } | undefined): boolean {
    return !size || (p.x >= 0 && p.y >= 0 && p.x <= size.width && p.y <= size.height);
}

/**
 * Project anchors/edges to container pixels. Only node buttons are culled when off-screen; a
 * segment is kept while either endpoint is in view (the overflow-hidden container clips it).
 */
export function projectOverlay(
    networks: OverlayNetwork[],
    anchors: Map<string, LatLng>,
    edges: OverlayEdge[],
    project: (latlng: LatLng) => PixelPoint,
    size?: { width: number; height: number },
): { nodes: OverlayNode[]; segments: OverlaySegment[] } {
    const nodes: OverlayNode[] = [];
    for (const n of networks) {
        const anchor = anchors.get(n.id);
        if (!anchor) continue;
        const p = project(anchor);
        nodes.push({
            id: n.id,
            name: n.name,
            type: n.type,
            memberCount: n.memberCount ?? n.memberships.length,
            x: p.x,
            y: p.y,
            inView: within(p, size),
        });
    }
    const segments: OverlaySegment[] = [];
    for (const e of edges) {
        const a = project(e.from);
        const b = project(e.to);
        segments.push({ id: e.id, kind: e.kind, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return { nodes, segments };
}
