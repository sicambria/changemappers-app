'use server';

import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import { getCurrentUser } from '@/app/actions/auth';
import { prisma, Visibility } from '@/lib/prisma';
import type { GraphNode, GraphLink, SystemicGraphData } from '@/types/graph';
import type { ApiResponse } from '@/types/common';
import { getPublicMemberWhereInput } from '@/lib/public-member-eligibility';
import { excludeBlockedUsersWhereInput } from '@/lib/blocking';
import { NETWORK_PROJECTION_MEMBERSHIP_WHERE } from '@/lib/network-access';
import { buildEventVisibilityWhere } from '@/lib/event-read-visibility';
import { canExposeProfileField, getProfileExposureSettings, splitProfileSkills, toVisibleStringArray } from '@/lib/profile-exposure';

/** Every member node has the same size: no level or other self-placement may change it. */
const USER_NODE_SIZE = 7;

type UserRow = {
    id: string; name: string; city: string | null; country: string | null;
    archetypes: string[];
    availability: string | null;
    federationSettings: unknown;
    skills: { skill: string; skillType: string }[];
    functionalProfile: { rdgMain: string[]; rdgInterested: string[] } | null;
    communityMemberships: { communityId: string }[];
    hostedEvents: { id: string }[];
};

type CommunityRow = {
    id: string; name: string; type: string; city: string | null; country: string | null;
    focusAreas: { focusArea: string }[];
    socialCauses: { id: string }[];
};

type EventRow = {
    id: string; title: string; type: string;
    location: string | null; category: string | null;
    communityId: string | null; hostId: string;
};

type CauseRow = { id: string; title: string; slug: string; rdgDomains: string[] };

function buildUserNodesAndLinks(users: UserRow[]): { nodes: GraphNode[]; links: GraphLink[] } {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    for (const u of users) {
        // Hidden profile fields never reach node metadata or edges (AUDIT-20261205-006).
        const exposure = getProfileExposureSettings(u.federationSettings);
        const { skills: experience, offers, needs } = splitProfileSkills(u.skills, exposure);
        const userSkills = [...experience, ...offers, ...needs];
        const visibleArchetypes = toVisibleStringArray(u.archetypes, exposure, 'showArchetypes');
        const showLocation = canExposeProfileField(exposure, 'showLocation');
        const userRDGs = toVisibleStringArray(
            [...(u.functionalProfile?.rdgMain || []), ...(u.functionalProfile?.rdgInterested || [])],
            exposure,
            'showRdgAreas',
        );
        nodes.push({
            id: `user-${u.id}`, label: u.name, type: 'USER', group: 1,
            val: USER_NODE_SIZE,
            metadata: {
                location: showLocation ? { city: u.city, country: u.country } : undefined,
                archetypes: visibleArchetypes, skills: userSkills, rdgs: userRDGs,
            },
        });
        for (const arch of visibleArchetypes) {
            links.push({ source: `user-${u.id}`, target: `arch-${arch}`, type: 'embodies', value: 1 });
        }
        for (const mem of u.communityMemberships) {
            links.push({ source: `user-${u.id}`, target: `comm-${mem.communityId}`, type: 'member', value: 2 });
        }
        for (const ev of u.hostedEvents) {
            links.push({ source: `user-${u.id}`, target: `event-${ev.id}`, type: 'hosts', value: 2 });
        }
    }
    return { nodes, links };
}

function buildCommunityNodesAndLinks(communities: CommunityRow[]): { nodes: GraphNode[]; links: GraphLink[] } {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    for (const c of communities) {
        nodes.push({
            id: `comm-${c.id}`, label: c.name, type: 'COMMUNITY', group: 2,
            val: 8 + c.focusAreas.length,
            metadata: { location: { city: c.city, country: c.country } },
        });
        for (const cause of c.socialCauses) {
            links.push({ source: `comm-${c.id}`, target: `cause-${cause.id}`, type: 'focuses_on', value: 1 });
        }
    }
    return { nodes, links };
}

function buildEventNodesAndLinks(events: EventRow[]): { nodes: GraphNode[]; links: GraphLink[] } {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    for (const e of events) {
        nodes.push({
            id: `event-${e.id}`, label: e.title, type: 'EVENT', group: 3,
            val: 6, metadata: { location: { city: e.location } },
        });
        if (e.communityId) {
            links.push({ source: `event-${e.id}`, target: `comm-${e.communityId}`, type: 'hosted_by', value: 1 });
        }
    }
    return { nodes, links };
}

function buildCauseNodes(causes: CauseRow[]): GraphNode[] {
    return causes.map(cause => ({
        id: `cause-${cause.id}`, label: cause.title, type: 'CAUSE', group: 4,
        val: 10, metadata: { rdgs: cause.rdgDomains },
    }));
}

type NetworkRow = {
    id: string; name: string; type: string; ownerId: string;
    latitude: number | null; longitude: number | null;
    memberships: { communityId: string | null; childNetworkId: string | null }[];
};

// Umbrella networks: a NETWORK node per network, a `member_of` edge from each
// member org (community→network) and a `nests_under` edge from each child
// network (network→network). Only ACTIVE memberships are surfaced.
function buildNetworkNodesAndLinks(networks: NetworkRow[], currentUserId: string): { nodes: GraphNode[]; links: GraphLink[] } {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    for (const n of networks) {
        nodes.push({
            id: `net-${n.id}`, label: n.name, type: 'NETWORK', group: 6,
            val: 10 + n.memberships.length,
            metadata: {
                networkType: n.type,
                ownedByMe: n.ownerId === currentUserId,
                location: { latitude: n.latitude, longitude: n.longitude },
            },
        });
        for (const m of n.memberships) {
            if (m.communityId) {
                links.push({ source: `comm-${m.communityId}`, target: `net-${n.id}`, type: 'member_of', value: 2 });
            } else if (m.childNetworkId) {
                links.push({ source: `net-${m.childNetworkId}`, target: `net-${n.id}`, type: 'nests_under', value: 3 });
            }
        }
    }
    return { nodes, links };
}

const ARCHETYPE_ENUM_LIST = ['MYCELIUM', 'KEYSTONE', 'POLLINATOR', 'PRISM', 'COMPOST', 'SENTINEL', 'ALCHEMIST', 'CANOPY', 'SPARK', 'ECHO', 'TIDE', 'HORIZON'];

function buildArchetypeNodes(archetypes: { slug: string; title: string }[]): GraphNode[] {
    const metadataMap = new Map(archetypes.map(a => [a.slug.toUpperCase(), a.title]));
    return ARCHETYPE_ENUM_LIST.map(archSlug => ({
        id: `arch-${archSlug}`, label: metadataMap.get(archSlug) || archSlug,
        type: 'ARCHETYPE', group: 5, val: 12,
    }));
}

// Communities the graph may draw, as nodes and as membership link targets (AUDIT-20261207-006).
function graphCommunityWhere() {
    return { deletedAt: null, moderationStatus: 'APPROVED' as const, visibility: { in: [Visibility.PUBLIC, Visibility.REGISTERED] } };
}

// Events the graph may draw, as nodes and as hosting link targets.
function graphEventWhere(eventVisibility: Awaited<ReturnType<typeof buildViewerEventVisibility>>) {
    return { deletedAt: null, status: 'UPCOMING' as const, moderationStatus: 'APPROVED' as const, AND: [eventVisibility] };
}

// Event read rules (same as the events listing): the graph must not widen them.
async function buildViewerEventVisibility(user: { id: string; isAdmin?: boolean }) {
    const isAdmin = user.isAdmin === true;
    // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-06-03,@event-read-visibility) — bounded by one viewer's ACTIVE memberships (id only); a take cap would silently hide member-visible events.
    const memberships = isAdmin ? [] : await prisma.communityMember.findMany({
        where: { userId: user.id, status: 'ACTIVE' },
        select: { communityId: true },
    });
    return buildEventVisibilityWhere({ id: user.id, isAdmin }, (memberships ?? []).map((m) => m.communityId));
}

export async function getSystemicGraphDataAction(): Promise<ApiResponse<SystemicGraphData>> {
    try {
        const userRes = await getCurrentUser();
        if ('error' in userRes) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }
        const currentUserId = userRes.data.user.id;

    const eventVisibility = await buildViewerEventVisibility(userRes.data.user);

    // We run these queries in parallel
    const [users, communities, events, causes, archetypes, networks] = await Promise.all([
      // 1. Fetch Users
      prisma.user.findMany({
        // Named members, so a block in either direction hides the pair from this graph.
        where: getPublicMemberWhereInput({ AND: [excludeBlockedUsersWhereInput(currentUserId)] }),
        take: 500,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          city: true,
          country: true,
          archetypes: true,
          availability: true,
          federationSettings: true,
          skills: { select: { skill: true, skillType: true } },
          functionalProfile: { select: { rdgMain: true, rdgInterested: true } },
          communityMemberships: { where: { status: 'ACTIVE', community: { is: graphCommunityWhere() } }, select: { communityId: true } },
          hostedEvents: { where: graphEventWhere(eventVisibility), select: { id: true } }
        }
      }),

      // 2. Fetch Communities
      prisma.community.findMany({
        where: graphCommunityWhere(),
        take: 300,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          type: true,
          city: true,
          country: true,
          focusAreas: { select: { focusArea: true } },
          socialCauses: { select: { id: true } }
        }
      }),

      // 3. Fetch Events
      prisma.event.findMany({
        where: graphEventWhere(eventVisibility),
        take: 200,
        orderBy: { startDate: 'asc' },
        select: {
          id: true,
          title: true,
          type: true,
          location: true,
          category: true,
          communityId: true,
          hostId: true
        }
      }),

      // 4. Fetch Causes (RDGs/domains)
      prisma.socialCause.findMany({
        take: 200,
        select: {
          id: true,
          title: true,
          slug: true,
          rdgDomains: true
        }
      }),

      // 5. Fetch Archetypes metadata
      prisma.communityArchetype.findMany({
        take: 100,
        select: { slug: true, title: true }
      }),

      // 6. Fetch Umbrella Networks + their ACTIVE membership edges
      prisma.network.findMany({
        where: { deletedAt: null, moderationStatus: 'APPROVED', visibility: { in: [Visibility.PUBLIC, Visibility.REGISTERED] } },
        take: 200,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          name: true,
          type: true,
          ownerId: true,
          latitude: true,
          longitude: true,
          memberships: {
            // Related entities must be live, approved and PUBLIC (AUDIT-20261103-018, D2 A).
            where: NETWORK_PROJECTION_MEMBERSHIP_WHERE,
            select: { communityId: true, childNetworkId: true }
          }
        }
      })
    ]);

        const userPart = buildUserNodesAndLinks(users);
        const commPart = buildCommunityNodesAndLinks(communities);
        const eventPart = buildEventNodesAndLinks(events);
        const networkPart = buildNetworkNodesAndLinks(networks, currentUserId);

        const nodes: GraphNode[] = [
            ...userPart.nodes,
            ...commPart.nodes,
            ...eventPart.nodes,
            ...buildCauseNodes(causes),
            ...buildArchetypeNodes(archetypes),
            ...networkPart.nodes,
        ];
        const links: GraphLink[] = [
            ...userPart.links,
            ...commPart.links,
            ...eventPart.links,
            ...networkPart.links,
        ];

        return { success: true, data: { nodes, links } };
    } catch (e: unknown) {
        logActionError('systemic graph fetch error', e);
        return { success: false, error: await localizeActionMessage('graph.loadFailed') };
    }
}
