'use server';

import { pickVisibleConnection } from '@/lib/connection-block-visibility';
import { excludeBlockedUsersWhereInput, isBlockedBetween } from '@/lib/blocking';
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import { z } from 'zod';
import prisma, { Archetype, Prisma, ConnectionStatus, ConnectionType } from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import { revalidatePath } from 'next/cache';
import { createNotificationRecord } from '@/lib/notifications';
import { connectionAcceptedNotificationText, forwardReciprocityNotificationText } from '@/lib/forward-reciprocity-notification';
import { rateLimitAsync } from '@/lib/rate-limit';
import { getConnectableMemberWhereInput, getPublicMemberWhereInput } from '@/lib/public-member-eligibility';
import { isRecentlyActive } from '@/lib/user-activity';
import { canExposeProfileField, getProfileExposureSettings } from '@/lib/profile-exposure';
import { ensureForwardReciprocityPrompt } from '@/app/actions/forward-reciprocity';

import type { ApiResponse } from '@/types/common';

// DTOs mirror the Prisma selects below (not the full models) so list actions
// return exactly what the queries project.
export interface ConnectionListItem {
    id: string;
    userId: string;
    name: string;
    profilePhoto: string | null;
    senderArchetypes: Archetype[];
    city: string | null;
    status: ConnectionStatus;
    type: ConnectionType;
    initiatedByMe: boolean;
    createdAt: Date;
}

export interface ConnectionRequestItem {
    id: string;
    senderId: string;
    senderName: string;
    senderPhoto: string | null;
    senderArchetypes: Archetype[];
    type: ConnectionType;
    message: string | null;
    createdAt: Date;
}

export interface RecommendedConnection {
    id: string;
    name: string;
    displayName: string | null;
    profilePhoto: string | null;
    city: string | null;
    archetypes: Archetype[];
    lastActiveAt: Date;
    isRecentlyActive: boolean;
}

// Schemas
const connectionRequestSchema = z.object({
    targetUserId: z.string().min(1),
    message: z.string().max(500).optional(),
    type: z.enum(['GENERAL', 'ROMANTIC', 'COFOUNDER', 'SUPPORT', 'MENTORING', 'PEER_LEARNING', 'COMMUNITY_MEMBER']).default('GENERAL'),
});

type ExistingConnectionResult = { done: true; response: ApiResponse<undefined> } | { done: false };

async function handleExistingConnection(
    existing: { id: string; status: string },
    message: string | undefined,
    type: string,
): Promise<ExistingConnectionResult> {
    if (existing.status === 'BLOCKED') {
        return { done: true, response: { success: false, error: await localizeActionMessage('connection.cannotRequestUser') } };
    }
    if (existing.status === 'PENDING') {
        return { done: true, response: { success: false, error: await localizeActionMessage('connection.alreadyRequested') } };
    }
    if (existing.status === 'ACCEPTED') {
        return { done: true, response: { success: false, error: await localizeActionMessage('connection.alreadyConnected') } };
    }
    if (existing.status === 'DECLINED') {
        await prisma.connection.update({
            where: { id: existing.id },
            data: { status: 'PENDING', message, type: type as ConnectionType }
        });
        revalidatePath('/connections');
        return { done: true, response: { success: true, data: undefined, message: await localizeActionMessage('connection.requestResent') } };
    }
    return { done: false };
}

type ReverseConnectionResult = { done: true; response: ApiResponse<undefined> } | { done: false };

async function handleReverseConnection(
    reverse: { id: string; status: string },
): Promise<ReverseConnectionResult> {
    if (reverse.status === 'PENDING') {
        await prisma.connection.update({
            where: { id: reverse.id },
            data: { status: 'ACCEPTED' }
        });
        revalidatePath('/connections');
        return { done: true, response: { success: true, data: undefined, message: await localizeActionMessage('connection.createdFromReverse') } };
    }
    if (reverse.status === 'BLOCKED') {
        return { done: true, response: { success: false, error: await localizeActionMessage('connection.cannotRequest') } };
    }
    return { done: false };
}

/**
 * Send a connection request
 */
export async function sendConnectionRequestAction(
    data: z.infer<typeof connectionRequestSchema>
): Promise<ApiResponse<undefined>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.loginRequired') };

        const userId = currentUser.data.user.id;

        const rl = await rateLimitAsync(`conn_${userId}`, 20, 3600000);
        if (!rl.success) {
            return { success: false, error: await localizeActionMessage('connection.rateLimited') };
        }

        const { targetUserId, message, type } = connectionRequestSchema.parse(data);

        if (userId === targetUserId) {
            return { success: false, error: await localizeActionMessage('connection.cannotConnectSelf') };
        }

        const targetUser = await prisma.user.findFirst({
            where: getConnectableMemberWhereInput({ id: targetUserId }),
            select: { id: true },
        });

        if (!targetUser) {
            return { success: false, error: await localizeActionMessage('connection.cannotRequestUser') };
        }

        // Check existing connection
        const existing = await prisma.connection.findUnique({
            where: {
                senderId_receiverId: {
                    senderId: userId,
                    receiverId: targetUserId
                }
            },
            select: { id: true, status: true }
        });

        // Check reverse connection (did they send one to us?)
        const reverse = await prisma.connection.findUnique({
            where: {
                senderId_receiverId: {
                    senderId: targetUserId,
                    receiverId: userId
                }
            },
            select: { id: true, status: true }
        });

        // A block held by the other side is honoured before a declined request can be reopened.
        if (existing && !(existing.status === 'DECLINED' && reverse?.status === 'BLOCKED')) {
            const result = await handleExistingConnection(existing, message, type);
            if (result.done) return result.response;
        }

        if (reverse) {
            const result = await handleReverseConnection(reverse);
            if (result.done) return result.response;
        }

        // Create new
        await prisma.connection.create({
            data: {
                senderId: userId,
                receiverId: targetUserId,
                message,
                type: type as ConnectionType,
                status: 'PENDING'
            }
        });

        revalidatePath('/profile');
        revalidatePath('/connections');
        return { success: true, data: undefined, message: await localizeActionMessage('connection.requestSent') };

    } catch (error) {
        logActionError('Connection request error', error);
        return { success: false, error: await localizeActionMessage('connection.requestFailed') };
    }
}

/**
 * Accept connection request
 */
export async function acceptConnectionRequestAction(
    connectionId: string
): Promise<ApiResponse<undefined>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.unauthorized') };
        const userId = currentUser.data.user.id;

        const conn = await prisma.connection.findUnique({ where: { id: connectionId }, select: { id: true, senderId: true, receiverId: true, status: true } });
        // AUDIT-20261103-004: only a PENDING request can be accepted (never a BLOCKED row).
        if (conn?.status !== 'PENDING') return { success: false, error: await localizeActionMessage('connection.requestNotFound') };

        if (conn.receiverId !== userId) {
            return { success: false, error: await localizeActionMessage('connection.notReceiver') };
        }

        // A request pending when a block was placed cannot be accepted across it.
        if (await isBlockedBetween(conn.senderId, userId)) return { success: false, error: await localizeActionMessage('connection.requestNotFound') };

        await prisma.connection.update({
            where: { id: connectionId },
            data: { status: 'ACCEPTED', respondedAt: new Date() }
        });

        await ensureForwardReciprocityPrompt({ trigger: 'ACCEPTED_MATCH', triggerEntityId: connectionId });

        // Notify sender
        await createNotificationRecord({
            userId: conn.senderId,
            type: 'CONNECTION_ACCEPTED',
            ...(await connectionAcceptedNotificationText(conn.senderId, currentUser.data.user.displayName || currentUser.data.user.name)),
            senderId: userId,
            link: `/profile/${userId}`
        });

        await createNotificationRecord({
            userId,
            type: 'FORWARD_RECIPROCITY_PROMPT',
            ...(await forwardReciprocityNotificationText(userId, 'passForward')),
            link: '/dashboard'
        });

        revalidatePath('/connections');
        return { success: true, data: undefined, message: await localizeActionMessage('connection.accepted') };
    } catch {
        return { success: false, error: await localizeActionMessage('common.operationFailed') };
    }
}

/**
 * Reject connection request
 */
export async function rejectConnectionRequestAction(
    connectionId: string
): Promise<ApiResponse<undefined>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.unauthorized') };
        const userId = currentUser.data.user.id;

        const conn = await prisma.connection.findUnique({ where: { id: connectionId }, select: { id: true, receiverId: true, status: true } });
        // AUDIT-20261103-004: only a PENDING request can be declined (never a BLOCKED row).
        if (conn?.status !== 'PENDING') return { success: false, error: await localizeActionMessage('connection.requestNotFound') };

        if (conn.receiverId !== userId) {
            return { success: false, error: await localizeActionMessage('connection.notReceiver') };
        }

        await prisma.connection.update({
            where: { id: connectionId },
            data: { status: 'DECLINED', respondedAt: new Date() }
        });

        revalidatePath('/connections');
        return { success: true, data: undefined, message: await localizeActionMessage('connection.rejected') };
    } catch {
        return { success: false, error: await localizeActionMessage('common.operationFailed') };
    }
}

/**
 * Remove connection (disconnect)
 */
export async function removeConnectionAction(
    targetUserId: string
): Promise<ApiResponse<undefined>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.unauthorized') };
        const userId = currentUser.data.user.id;

        // Both directed rows: a block can sit beside an older row in the other direction.
        const rows = await prisma.connection.findMany({
            where: {
                OR: [
                    { senderId: userId, receiverId: targetUserId },
                    { senderId: targetUserId, receiverId: userId }
                ]
            },
            select: { id: true, status: true, senderId: true },
            take: 2
        });

        // AUDIT-20261103-004: a block may only be lifted by the blocker (sender). Any other
        // row goes first; the caller's own block only when nothing else is left.
        const conn = pickVisibleConnection(rows.filter((row) => row.status !== 'BLOCKED'), userId)
            ?? pickVisibleConnection(rows, userId);

        if (!conn) return { success: false, error: await localizeActionMessage('connection.notFound') };

        await prisma.connection.delete({
            where: { id: conn.id }
        });

        revalidatePath('/profile');
        return { success: true, data: undefined, message: await localizeActionMessage('connection.removed') };
    } catch {
        return { success: false, error: await localizeActionMessage('common.deleteFailed') };
    }
}

/**
 * Get my connections
 */
export async function getConnectionsAction(
    status: ConnectionStatus = 'ACCEPTED'
): Promise<ApiResponse<ConnectionListItem[]>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.loginRequired') };
        const userId = currentUser.data.user.id;

        // Server action arguments are not type-checked at runtime; an object here would act as a filter.
        if (!Object.values(ConnectionStatus).includes(status)) return { success: false, error: await localizeActionMessage('connection.fetchFailed') };

const connections = await prisma.connection.findMany({
// A block is listed only for the person who placed it.
where: status === 'BLOCKED'
? { senderId: userId, status }
: {
OR: [
{ senderId: userId },
{ receiverId: userId }
],
status
},
select: {
id: true,
status: true,
type: true,
createdAt: true,
senderId: true,
receiverId: true,
sender: { select: { id: true, name: true, displayName: true, profilePhoto: true, city: true, archetypes: true, federationSettings: true } },
receiver: { select: { id: true, name: true, displayName: true, profilePhoto: true, city: true, archetypes: true, federationSettings: true } }
},
orderBy: { createdAt: 'desc' },
take: 200
});

        // Map to friend object (the other user)
        const mapped = connections.map((c) => {
            const isSender = c.senderId === userId;
            const otherUser = isSender ? c.receiver : c.sender;
            const exposure = getProfileExposureSettings(otherUser.federationSettings);
            return {
                id: c.id,
                userId: otherUser.id, // The friend's ID
                name: otherUser.displayName || otherUser.name,
                profilePhoto: canExposeProfileField(exposure, 'showAvatar') ? otherUser.profilePhoto : null,
                senderArchetypes: canExposeProfileField(exposure, 'showArchetypes') ? otherUser.archetypes || [] : [],
                city: canExposeProfileField(exposure, 'showLocation') ? otherUser.city : null,
                status: c.status,
                type: c.type,
                initiatedByMe: isSender,
                createdAt: c.createdAt
            };
        });

        return { success: true, data: mapped };
    } catch (e) {
        logActionError('getConnectionsAction', e);
        return { success: false, error: await localizeActionMessage('connection.fetchFailed') };
    }
}
/**
 * Get pending connection requests (received)
 */
export async function getConnectionRequestsAction(): Promise<ApiResponse<ConnectionRequestItem[]>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) return { success: false, error: await localizeActionMessage('common.loginRequired') };
        const userId = currentUser.data.user.id;

  const requests = await prisma.connection.findMany({
    where: {
      receiverId: userId,
      status: 'PENDING',
      sender: excludeBlockedUsersWhereInput(userId)
    },
    select: {
      id: true,
      type: true,
      message: true,
      createdAt: true,
      sender: { select: { id: true, name: true, displayName: true, profilePhoto: true, city: true, archetypes: true, federationSettings: true } }
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

        const mapped = requests.map((c) => {
            const exposure = getProfileExposureSettings(c.sender.federationSettings);
            return {
                id: c.id,
                senderId: c.sender.id,
                senderName: c.sender.displayName || c.sender.name,
                senderPhoto: canExposeProfileField(exposure, 'showAvatar') ? c.sender.profilePhoto : null,
                senderArchetypes: canExposeProfileField(exposure, 'showArchetypes') ? c.sender.archetypes || [] : [],
                type: c.type,
                message: c.message,
                createdAt: c.createdAt
            };
        });

        return { success: true, data: mapped };
    } catch (e) {
        logActionError('getConnectionRequestsAction', e);
        return { success: false, error: await localizeActionMessage('connection.requestsFetchFailed') };
    }
}

/**
 * Get connection status with a specific user
 */
export async function getConnectionStatusAction(targetUserId: string): Promise<ApiResponse<{ status: ConnectionStatus | 'NONE', isSender: boolean, connectionId?: string }>> {
    try {
        const currentUser = await getCurrentUser();
        // Allow unauthenticated to see 'NONE' (or handle via UI)
        if (!currentUser.success || !currentUser.data) return { success: true, data: { status: 'NONE', isSender: false } };
        const userId = currentUser.data.user.id;

        if (userId === targetUserId) return { success: true, data: { status: 'NONE', isSender: false } }; // Self-check handled in UI usually

        const rows = await prisma.connection.findMany({
            where: {
                OR: [
                    { senderId: userId, receiverId: targetUserId },
                    { senderId: targetUserId, receiverId: userId }
                ]
            },
            select: { id: true, status: true, senderId: true },
            take: 2
        });
        const conn = pickVisibleConnection(rows, userId);

        if (!conn) {
            return { success: true, data: { status: 'NONE', isSender: false } };
        }

        return {
            success: true,
            data: {
                status: conn.status,
                isSender: conn.senderId === userId,
                connectionId: conn.id
            }
        };
    } catch (e) {
        logActionError('getConnectionStatusAction', e);
        return { success: false, error: await localizeActionMessage('connection.statusFetchFailed') };
    }
}

/**
 * Get recommended connections
 * Simple logic: recent active users or random for now.
 */
const MAX_RECOMMENDATIONS = 50;

export async function getRecommendedConnectionsAction(limit = 10): Promise<ApiResponse<RecommendedConnection[]>> {
    try {
        const currentUser = await getCurrentUser();
        let userId = '';
        if (currentUser.success && currentUser.data) {
            userId = currentUser.data.user.id;
        }

        // Get IDs of existing connections to exclude
        const excludedIds: string[] = [userId]; // Exclude self
        if (userId) {
    const connections = await prisma.connection.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }]
      },
      select: { senderId: true, receiverId: true },
      take: 500,
    });
            connections.forEach((c) => {
                excludedIds.push(c.senderId === userId ? c.receiverId : c.senderId);
            });
        }

        // AUDIT-20261103-005: anonymous callers only see PUBLIC-visibility members; clamp page size.
        // The id list above is capped, so blocks are also excluded in the query itself.
        const baseFilter: Prisma.UserWhereInput = { id: { notIn: excludedIds }, AND: userId ? [excludeBlockedUsersWhereInput(userId)] : [] };
        const take = Math.min(Math.max(Math.trunc(Number(limit)) || 10, 1), MAX_RECOMMENDATIONS);
        const users = await prisma.user.findMany({
            where: getConnectableMemberWhereInput(
                // AUDIT-20261207-009: signed-in members see PUBLIC and REGISTERED profiles only.
                getPublicMemberWhereInput(userId ? baseFilter : { AND: [baseFilter, { profileVisibility: 'PUBLIC' }] }),
            ),
            take,
            orderBy: { createdAt: 'desc' }, // Newest first for now
            select: {
                id: true,
                name: true,
                displayName: true,
                profilePhoto: true,
                city: true,
                archetypes: true,
                federationSettings: true,
                primaryLanguage: true,
                spokenLanguages: true,
                lastActiveAt: true,

            }
        });

        // Explicit card projection (AUDIT-20261103-005): never forward row fields beyond the card.
        return { success: true, data: users.map((user) => {
            const exposure = getProfileExposureSettings(user.federationSettings);
            return {
                id: user.id, name: user.name, displayName: user.displayName,
                profilePhoto: canExposeProfileField(exposure, 'showAvatar') ? user.profilePhoto : null,
                city: canExposeProfileField(exposure, 'showLocation') ? user.city : null,
                archetypes: canExposeProfileField(exposure, 'showArchetypes') ? user.archetypes : [],
                primaryLanguage: user.primaryLanguage,
                spokenLanguages: user.spokenLanguages, lastActiveAt: user.lastActiveAt,
                isRecentlyActive: isRecentlyActive(user.lastActiveAt),
            };
        }) };
    } catch (e) {
        logActionError('getRecommendedConnectionsAction', e);
        return { success: false, error: await localizeActionMessage('connection.recommendationsFetchFailed') };
    }
}
