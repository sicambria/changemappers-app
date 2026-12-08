import type { Prisma } from '@/lib/prisma';
import type { NetworkType } from '@/lib/prisma-shared';
import { NETWORK_PROJECTION_CHILD_WHERE, NETWORK_PROJECTION_COMMUNITY_WHERE, NETWORK_PROJECTION_MEMBERSHIP_WHERE } from '@/lib/network-access';
import type { OverlayMember } from '@/lib/network-geo-overlay';

/** Max networks in the public directory (bounds the list and the geo-overlay payload). */
export const NETWORK_DIRECTORY_LIMIT = 500;
/** Max membership rows returned per network in the directory. */
export const NETWORK_MEMBERSHIP_LIMIT = 200;

/**
 * Prisma args for the public network directory. Active memberships are kept when they are child
 * networks, or a community that is public, approved, not deleted and located — so non-public
 * community coordinates never reach the client (the page is anonymous-reachable). The overlay
 * only reads coordinates, never community names.
 */
export function buildNetworkDirectoryArgs() {
    return {
        where: {
            deletedAt: null,
            moderationStatus: 'APPROVED',
            visibility: 'PUBLIC',
        },
        orderBy: { updatedAt: 'desc' },
        take: NETWORK_DIRECTORY_LIMIT,
        select: {
            id: true,
            name: true,
            description: true,
            type: true,
            website: true,
            latitude: true,
            longitude: true,
            // Count only projectable affiliations so the number never reveals hidden entities (AUDIT-20261103-018).
            _count: { select: { memberships: { where: NETWORK_PROJECTION_MEMBERSHIP_WHERE } } },
            memberships: {
                where: {
                    status: 'ACTIVE',
                    OR: [
                        { childNetworkId: { not: null }, childNetwork: { is: NETWORK_PROJECTION_CHILD_WHERE } },
                        {
                            community: {
                                is: {
                                    ...NETWORK_PROJECTION_COMMUNITY_WHERE,
                                    latitude: { not: null },
                                    longitude: { not: null },
                                },
                            },
                        },
                    ],
                },
                // Bound per-network membership rows so one large network cannot blow up the RSC payload.
                take: NETWORK_MEMBERSHIP_LIMIT,
                select: {
                    communityId: true,
                    childNetworkId: true,
                    community: { select: { latitude: true, longitude: true } },
                },
            },
        },
    } satisfies Prisma.NetworkFindManyArgs;
}

type DirectoryRow = {
    id: string;
    name: string;
    description: string | null;
    type: NetworkType;
    website: string | null;
    latitude: number | null;
    longitude: number | null;
    _count: { memberships: number };
    memberships: OverlayMember[];
};

/**
 * Directory rows to client props. A child network outside the directory set (private /
 * unapproved / deleted / over the cap) is dropped so it neither draws an edge nor leaks its
 * location through a parent's centroid.
 */
export function toDirectoryItems(rows: DirectoryRow[]) {
    const directoryIds = new Set(rows.map((row) => row.id));
    return rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        type: row.type,
        website: row.website,
        memberCount: row._count.memberships,
        latitude: row.latitude,
        longitude: row.longitude,
        memberships: row.memberships.filter(
            (m) => m.communityId !== null || (m.childNetworkId !== null && directoryIds.has(m.childNetworkId)),
        ),
    }));
}
