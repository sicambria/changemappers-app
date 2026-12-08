'use server';

import { logActionError } from '@/lib/action-logger';
import prisma from '@/lib/prisma';
import { ApiResponse } from '@/types';
import { getCurrentUser } from '@/app/actions/auth';
import { softDeleteWithAudit } from '@/lib/audit';
import { rateLimitAsync } from '@/lib/rate-limit';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import { decryptHighRiskContent, encryptHighRiskContent } from '@/lib/high-risk-content-crypto';
import {
    getRecordedSocketMessageId,
    recordSocketMessageId,
} from '@/lib/socket-dedupe';
import sanitizeHtml from 'sanitize-html';
import { z } from 'zod';

const MESSAGE_MAX_LENGTH = 2000;
// Bounded window of recent messages returned by getMessagesAction.
const MESSAGE_HISTORY_LIMIT = 500;
// DTO mirrors the getMessagesAction Prisma select (decrypted content at rest in transit).
export interface MessageDTO {
    id: string;
    content: string;
    createdAt: Date;
    senderId: string;
    receiverId: string;
    sender: {
        id: string;
        name: string;
        profilePhoto: string | null;
    };
}
const DIRECT_MESSAGE_ENCRYPTION_CONTEXT = 'changemappers:direct-message:v1';

const sendMessageSchema = z.object({
    receiverId: z.string().min(1).max(191),
    content: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH),
});

function sanitizeMessageContent(content: string): string {
    return sanitizeHtml(content, {
        allowedTags: [],
        allowedAttributes: {},
    }).trim();
}

function decryptDirectMessageContent(content: string): string {
    return decryptHighRiskContent(content, DIRECT_MESSAGE_ENCRYPTION_CONTEXT);
}

type SendMessageData = { id: string, content: string, createdAt: Date, senderId: string, receiverId: string };

/**
 * Resolve a retried idempotency key to the already-inserted row (transient,
 * same-process map shared with the socket path). Returns the row on a hit,
 * null when the send must proceed to insert.
 */
async function resolveDuplicateSend(
    userId: string,
    dedupeKey: string,
): Promise<SendMessageData | null> {
    if (!dedupeKey) return null;
    const recordedId = getRecordedSocketMessageId(userId, dedupeKey);
    if (!recordedId) return null;
    const existing = await prisma.message.findUnique({
        where: { id: recordedId },
        select: { id: true, content: true, createdAt: true, senderId: true, receiverId: true },
    });
    if (existing?.senderId !== userId) return null;
    return { ...existing, content: decryptDirectMessageContent(existing.content) };
}

/** Single-attempt duplicate lookup: returns the original row on a key hit. */
async function tryDuplicateSend(
    userId: string,
    clientMessageId: unknown,
): Promise<SendMessageData | null> {
    const dedupeKey = typeof clientMessageId === 'string' ? clientMessageId : '';
    if (!dedupeKey) return null;
    return resolveDuplicateSend(userId, dedupeKey);
}

/** Record a fresh insert against its idempotency key; no-op without a key. */
function recordDedupeSend(userId: string, clientMessageId: unknown, messageId: string): void {
    if (typeof clientMessageId !== 'string' || clientMessageId.length === 0) return;
    recordSocketMessageId(userId, clientMessageId, messageId);
}

/**
 * Recipient/block preconditions for a send. Returns the user-facing error
 * message when the send must be refused, null when it may proceed.
 */
async function checkSendAllowed(userId: string, receiverId: string): Promise<string | null> {
    if (userId === receiverId) {
        return 'Cannot send message to yourself';
    }

    const receiver = await prisma.user.findUnique({
        where: { id: receiverId },
        select: { id: true },
    });
    if (!receiver) {
        return 'Recipient not found';
    }

    const block = await prisma.connection.findFirst({
        where: {
            status: 'BLOCKED',
            OR: [
                { senderId: userId, receiverId },
                { senderId: receiverId, receiverId: userId },
            ],
        },
        select: { id: true },
    });
    if (block) {
        return 'Cannot send message to this user';
    }

    return null;
}

function encryptDirectMessageContent(content: string): string {
    return encryptHighRiskContent(content, DIRECT_MESSAGE_ENCRYPTION_CONTEXT);
}

// Action to get unread message count for the current user
export async function getUnreadMessageCountAction(userId: string): Promise<ApiResponse<number>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: 'Unauthorized' };
        }

        const count = await prisma.message.count({
            where: {
                receiverId: userId,
                isRead: false,
            },
        });

        return { success: true, data: count };
    } catch (error) {
        logActionError('Error fetching unread count', error);
        return { success: false, error: 'Failed to fetch unread count' };
    }
}

// Action to mark messages as read for a specific sender
export async function markMessagesAsReadAction(userId: string, senderId: string): Promise<ApiResponse<void>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: 'Unauthorized' };
        }

        await prisma.message.updateMany({
            where: {
                receiverId: userId,
                senderId: senderId,
                isRead: false,
            },
            data: {
                isRead: true,
            },
        });

        return { success: true, data: undefined };
    } catch (error) {
        logActionError('Error marking messages as read', error);
        return { success: false, error: 'Failed to mark messages as read' };
    }
}

// Action to get conversation history with a specific user
export async function getMessagesAction(partnerId: string): Promise<ApiResponse<MessageDTO[]>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) {
            return { success: false, error: 'Unauthorized' };
        }
        const userId = currentUser.data.user.id;

        // Fetch the NEWEST bounded window, then reverse to ascending for display.
        // orderBy desc + take ensures the most recent messages are never dropped
        // once a conversation exceeds the cap (was: oldest 500 ascending, which
        // silently hid recent messages in long conversations).
        const messages = await prisma.message.findMany({
            where: {
                // AUDIT-20260613-037: never surface soft-deleted messages.
                deletedAt: null,
                OR: [
                    { senderId: userId, receiverId: partnerId },
                    { senderId: partnerId, receiverId: userId },
                ],
            },
            orderBy: {
                createdAt: 'desc',
            },
            take: MESSAGE_HISTORY_LIMIT,
            select: {
                id: true,
                content: true,
                createdAt: true,
                senderId: true,
                receiverId: true,
                sender: {
                    select: {
                        id: true,
                        name: true,
                        profilePhoto: true,
                        federationSettings: true,
                    },
                },
            },
        });

        return {
            success: true,
            // Reverse the newest-first window back to ascending (oldest → newest)
            // so the returned contract is unchanged for callers.
            data: messages
                .toReversed()
                .map((message) => ({
                    ...message,
                    // AUDIT-20261205-006: the partner's hidden photo stays hidden (own card exempt).
                    sender: redactHiddenCardFields(message.sender, userId),
                    content: decryptDirectMessageContent(message.content),
                })),
        };
    } catch (error) {
        logActionError('Error fetching messages', error);
        return { success: false, error: 'Failed to fetch messages' };
    }
}

// Action to send a message to a user
export async function sendMessageAction(
    receiverId: string,
    content: string,
    clientMessageId?: string,
): Promise<ApiResponse<{ id: string, content: string, createdAt: Date, senderId: string, receiverId: string }>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) {
            return { success: false, error: 'Unauthorized' };
        }
        const userId = currentUser.data.user.id;

        const parsed = sendMessageSchema.safeParse({ receiverId, content });
        if (!parsed.success) {
            return { success: false, error: 'Invalid message' };
        }

        const rl = await rateLimitAsync(`msg_${userId}`, 30, 60000);
        if (!rl.success) {
            return { success: false, error: 'Too many messages — please slow down.' };
        }

        const allowedError = await checkSendAllowed(userId, parsed.data.receiverId);
        if (allowedError) {
            return { success: false, error: allowedError };
        }

        const sanitizedContent = sanitizeMessageContent(parsed.data.content);
        if (sanitizedContent.length === 0) {
            return { success: false, error: 'Invalid message' };
        }

        // Transient idempotency shared with the socket path (same process in
        // custom-server mode; a no-op map elsewhere): a retried key resolves to
        // the original row instead of inserting twice.
        const duplicate = await tryDuplicateSend(userId, clientMessageId);
        if (duplicate) {
            return { success: true, data: duplicate };
        }

        const encryptedContent = encryptDirectMessageContent(sanitizedContent);
        const message = await prisma.message.create({
            data: {
                senderId: userId,
                receiverId: parsed.data.receiverId,
                content: encryptedContent,
                isRead: false,
            },
            select: {
                id: true,
                content: true,
                createdAt: true,
                senderId: true,
                receiverId: true,
            }
        });
        recordDedupeSend(userId, clientMessageId, message.id);

        return { success: true, data: { ...message, content: sanitizedContent } };
    } catch (error: unknown) {
        logActionError('Send message action error', error);
        return { success: false, error: 'Failed to send message' };
    }
}

// Soft-delete a message the current user sent (AUDIT-20260613-037). Only the
// sender may delete their own message; deletion is a soft-delete with an audit
// trail and removes the message from future history fetches.
export async function deleteMessageAction(messageId: string): Promise<ApiResponse<void>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) {
            return { success: false, error: 'Unauthorized' };
        }
        const userId = currentUser.data.user.id;

        const message = await prisma.message.findUnique({
            where: { id: messageId },
            select: { id: true, senderId: true, deletedAt: true },
        });
        // Generic not-found avoids leaking the existence of others' messages.
        if (!message || message.deletedAt || message.senderId !== userId) {
            return { success: false, error: 'Message not found' };
        }

        await softDeleteWithAudit('message', messageId, userId, currentUser.data.user.email);
        return { success: true, data: undefined };
    } catch (error: unknown) {
        logActionError('Delete message action error', error);
        return { success: false, error: 'Failed to delete message' };
    }
}
