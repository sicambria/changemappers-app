import { revalidatePath } from 'next/cache';
import prisma, { type NotificationType } from '@/lib/prisma';
import { isSafeClientDestination } from '@/lib/url-safety';

export type NotificationCreateInput = {
    userId: string;
    type: NotificationType;
    title: string;
    message?: string;
    link?: string;
    senderId?: string;
    eventId?: string;
    communityId?: string;
};

export async function createNotificationRecord(input: NotificationCreateInput) {
    const notification = await prisma.notification.create({
        data: {
            userId: input.userId,
            type: input.type,
            title: input.title,
            message: input.message,
            // Allowlist at the write boundary (AUDIT-20261019-043): stored links
            // are rendered into router.push, so drop anything that is not a
            // relative path instead of persisting an open-redirect payload.
            // All live writers pass relative paths; fail-closed without throwing.
            link: input.link && isSafeClientDestination(input.link) ? input.link : undefined,
            senderId: input.senderId,
            eventId: input.eventId,
            communityId: input.communityId,
        }
    });

    revalidatePath('/');
    return notification;
}
