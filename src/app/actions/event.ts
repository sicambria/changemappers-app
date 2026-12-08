'use server';

import { logActionError } from '@/lib/action-logger';
import { isDynamicServerUsageError } from '@/lib/server-action-errors';
import { localizeActionMessage, localizeActionZodError } from '@/lib/action-result-i18n';
import { z } from 'zod';
import prisma, { AuditAction, EventRole, EventStatus, ModerationStatus, Prisma, RsvpStatus } from '@/lib/prisma';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getCurrentUser } from '@/app/actions/auth';
import { createAuditLog } from '@/lib/audit';
import { CACHE_TAG_EVENTS } from '@/lib/cache-tags';
import { canEditEvent, canManageCommunityEvents } from '@/lib/permissions';
import { isHttpUrl } from '@/lib/url-safety';
import { buildEventVisibilityWhere, type EventViewer } from '@/lib/event-read-visibility';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import { normalizeUploadedImageDataUrl, UploadedImageNormalizationError } from '@/lib/uploaded-images';

import type { ApiResponse } from '@/types/common';


type EventPersonProjection = { id: string; name: string; displayName: string | null; profilePhoto: string | null };
// Row shape before redaction: carries the member's exposure settings, which never leave the action.
type EventPersonRow = EventPersonProjection & { federationSettings?: unknown };
type EventOrganizerProjection = { id: string; name: string | null; displayName: string | null; profilePhoto: string | null };
type EventOrganizerRow = EventOrganizerProjection & { federationSettings?: unknown };
type EventCommunityProjection = { id: string; name: string; city?: string | null; coverImage?: string | null } | null;

type EventRdgProjection = { id: string; key?: string | null; label: string; labelHu?: string | null; category?: string | null };
type EventSocialCauseProjection = { id: string; slug: string; title: string };
type EventRsvpProjection = {
  id: string;
  status: RsvpStatus;
  User: EventPersonProjection;
};
type EventRsvpRow = Omit<EventRsvpProjection, 'User'> & { User: EventPersonRow };
// Full Event row (create/update return the unprojected record).
type EventRecord = Prisma.EventGetPayload<true>;
type EventListRow = {
  id: string;
  title: string;
  description: string | null;
  startDate: Date;
  endDate: Date | null;
  location: string | null;
  isOnline: boolean;
  onlineLink: string | null;
  capacity: number | null;
  category: string;
  type: string;
  coverImage: string | null;
  status: string;
  User_Event_hostIdToUser: EventPersonRow;
  Community: EventCommunityProjection;
  socialCauses: Array<{ socialCause: EventSocialCauseProjection }>;
  rdgTags: Array<{ RegenerativeGoal: EventRdgProjection }>;
  _count: { EventRsvp: number };
};
type EventDetailRow = EventListRow & {
  organizers: Array<{ role: string; user: EventOrganizerRow }>;
  EventRsvp: EventRsvpRow[];
  moderationStatus: ModerationStatus;
  hostId: string;
  communityId: string | null;
};

type EventRdgDTO = ReturnType<typeof mapEventRdg>;

// Detail DTO: the fetchEventDetail row plus the mapped aliases returned to callers.
export type EventDetailDTO = Omit<EventDetailRow, 'socialCauses' | 'rdgTags' | 'EventRsvp' | 'organizers' | 'User_Event_hostIdToUser'> & {
  User_Event_hostIdToUser: EventPersonProjection;
  organizers: Array<{ role: string; user: EventOrganizerProjection }>;
  host: EventPersonProjection;
  community: EventCommunityProjection;
  causes: EventSocialCauseProjection[];
  rdgTags: EventRdgDTO[];
  rsvps: EventRsvpProjection[];
};

function mapEventRdg(goal: EventRdgProjection) {
  return { id: goal.id, key: goal.key ?? goal.id, title: goal.label, label: goal.label, labelHu: goal.labelHu ?? null, category: goal.category ?? null };
}

/** List projection: aliases plus the host card with the member's hidden fields cleared. */
function toEventListItem(event: EventListRow, viewerId?: string | null) {
  const host = redactHiddenCardFields(event.User_Event_hostIdToUser, viewerId);
  return {
    ...event,
    User_Event_hostIdToUser: host,
    host,
    community: event.Community,
    causes: event.socialCauses.map((link) => link.socialCause),
    rdgTags: event.rdgTags.map((link) => mapEventRdg(link.RegenerativeGoal)),
    _count: { rsvps: event._count.EventRsvp },
  };
}

/** Detail projection: host, organizer and attendee cards with hidden fields cleared (viewer's own card kept). */
function toEventDetailDTO(row: EventDetailRow, viewerId: string | null): EventDetailDTO {
  // The raw EventRsvp rows (unredacted, with exposure settings) must not travel with the spread.
  const { EventRsvp, ...event } = row;
  const host = redactHiddenCardFields(event.User_Event_hostIdToUser, viewerId);
  return {
    ...event,
    User_Event_hostIdToUser: host,
    host,
    community: event.Community,
    organizers: event.organizers.map((o) => ({ ...o, user: redactHiddenCardFields(o.user, viewerId) })),
    causes: event.socialCauses.map((link) => link.socialCause),
    rdgTags: event.rdgTags.map((link) => mapEventRdg(link.RegenerativeGoal)),
    rsvps: EventRsvp.map((rsvp) => ({ ...rsvp, User: redactHiddenCardFields(rsvp.User, viewerId) })),
  };
}

const blankStringToUndefined = (value: unknown) => {
  if (typeof value === 'string' && value.trim().length === 0) {
    return undefined;
  }
  return value;
};

const optionalRelationIdSchema = z.preprocess(
  blankStringToUndefined,
  z.string().trim().min(1).nullable().optional(),
);

const relationIdArraySchema = (max: number) => z.preprocess(
  (value) => Array.isArray(value) ? value.filter((item) => !(typeof item === 'string' && item.trim().length === 0)) : value,
  z.array(z.string().trim().min(1)).max(max).optional(),
);

// Validation Schemas
const createEventSchema = z.object({
    title: z.string().min(3, 'event.validation.titleMin').max(100),
    description: z.string().max(2000).optional(),
    startDateTime: z.date().or(z.string().transform(val => new Date(val))),
    endDateTime: z.date().or(z.string().transform(val => new Date(val))).optional(),
  location: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  isOnline: z.boolean().default(false),
    onlineLink: z.url().refine((value) => isHttpUrl(value), 'Only HTTP or HTTPS URLs are allowed').optional().or(z.literal('')),
    isPublic: z.boolean().default(true),
    maxAttendees: z.number().int().positive().optional(),
    category: z.enum(['WORKSHOP', 'MEETUP', 'CELEBRATION', 'OPEN_SPACE', 'WORKDAY', 'OPEN_DAY', 'TRAINING', 'RETREAT', 'OTHER']).default('MEETUP'),
    communityId: optionalRelationIdSchema.optional(),
    causeIds: relationIdArraySchema(20).optional(),
    rdgIds: relationIdArraySchema(30).optional(),
});

const eventFilterSchema = z.object({
    startDate: z.date().optional(),
    endDate: z.date().optional(),
    type: z.enum(['PUBLIC', 'COMMUNITY', 'PRIVATE']).optional(),
    category: z.enum(['WORKSHOP', 'MEETUP', 'CELEBRATION', 'OPEN_SPACE', 'WORKDAY', 'OPEN_DAY', 'TRAINING', 'RETREAT', 'OTHER']).optional(),
    search: z.string().optional(),
    location: z.string().optional(),
    causeId: z.string().optional(),
    rdgId: z.string().optional(),
    timeFilter: z.enum(['THIS_WEEK', 'THIS_MONTH', 'NEXT_MONTH', 'PAST']).optional(),
});

function applyTimeFilter(where: Record<string, unknown>, timeFilter: string): void {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay() + 1);
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const startOfFollowingMonth = new Date(now.getFullYear(), now.getMonth() + 2, 1);

    if (timeFilter === 'THIS_WEEK') where.startDate = { gte: startOfWeek, lt: endOfWeek };
    else if (timeFilter === 'THIS_MONTH') where.startDate = { gte: startOfMonth, lt: startOfNextMonth };
    else if (timeFilter === 'NEXT_MONTH') where.startDate = { gte: startOfNextMonth, lt: startOfFollowingMonth };
    else if (timeFilter === 'PAST') {
        where.startDate = { lt: now };
        delete where.status;
    }
}

function applyTypeFilter(where: Record<string, unknown>, type: string | undefined, viewer: EventViewer, activeCommunityIds: string[]): void {
    if (!type || type === 'PUBLIC' || viewer == null) return;
    where.type = type;
    where.AND = [buildEventVisibilityWhere(viewer, activeCommunityIds)];
}

function buildEventWhereClause(
    filter?: z.infer<typeof eventFilterSchema>,
    viewer: EventViewer = null,
    activeCommunityIds: string[] = [],
): Record<string, unknown> {
    const where: Record<string, unknown> = {
        deletedAt: null,
        moderationStatus: 'APPROVED',
        status: { in: ['UPCOMING', 'ONGOING'] },
        type: 'PUBLIC',
    };

    if (!filter) return where;

    const validated = eventFilterSchema.parse(filter);
    if (validated.startDate) where.startDate = { gte: validated.startDate };
    if (validated.endDate) where.startDate = { ...(where.startDate as Record<string, Date> | undefined), lte: validated.endDate };
    if (validated.timeFilter) applyTimeFilter(where, validated.timeFilter);
    // Anonymous callers are always PUBLIC (a caller-supplied COMMUNITY/PRIVATE
    // type must never override the safe predicate). Signed-in callers asking for
    // a non-PUBLIC type additionally get the viewer-visibility fragment.
    applyTypeFilter(where, validated.type, viewer, activeCommunityIds);
    if (validated.category) where.category = validated.category;
    if (validated.location) where.location = { contains: validated.location.trim(), mode: 'insensitive' };
    if (validated.causeId) where.socialCauses = { some: { causeId: validated.causeId } };
    if (validated.rdgId) where.rdgTags = { some: { rdgId: validated.rdgId } };
    if (validated.search) {
        where.OR = [
            { title: { contains: validated.search, mode: 'insensitive' } },
            { description: { contains: validated.search, mode: 'insensitive' } },
        ];
    }
    return where;
}

async function resolveEventViewer(): Promise<EventViewer> {
    const current = await getCurrentUser();
    const user = current?.success ? current.data?.user : undefined;
    return user ? { id: user.id, isAdmin: user.isAdmin === true } : null;
}

async function loadActiveCommunityIds(viewer: EventViewer): Promise<string[]> {
    if (viewer == null || viewer.isAdmin) return [];
    // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-06-03,@event-read-visibility) — bounded by one viewer's ACTIVE memberships (id only); a take cap would silently hide member-visible events.
    const memberships = await prisma.communityMember.findMany({
        where: { userId: viewer.id, status: 'ACTIVE' },
        select: { communityId: true },
    });
    return (memberships ?? []).map((m) => m.communityId);
}

export async function getEvents(filter?: z.infer<typeof eventFilterSchema>) {
    // Public lists skip the viewer lookup, so a host's own card is redacted there too (safe direction).
    const needsViewer = filter?.type != null && filter.type !== 'PUBLIC';
    const viewer = needsViewer ? await resolveEventViewer() : null;
    const where = buildEventWhereClause(filter, viewer, await loadActiveCommunityIds(viewer));

	const events = await prisma.event.findMany({
	  where,
	  orderBy: { startDate: 'asc' },
	  take: 200,
      select: {
        id: true,
        title: true,
        description: true,
        startDate: true,
        endDate: true,
        location: true,
        isOnline: true,
        onlineLink: true,
        capacity: true,
        category: true,
        type: true,
        coverImage: true,
        status: true,
        Community: {
          select: {
            id: true,
            name: true,
            city: true,
            coverImage: true
          }
        },
        socialCauses: {
          select: {
            socialCause: {
              select: { id: true, slug: true, title: true }
            }
          },
          take: 8
        },
        rdgTags: {
          select: {
            RegenerativeGoal: {
              select: { id: true, key: true, label: true, labelHu: true, category: true }
            }
          },
          take: 8
        },
        User_Event_hostIdToUser: {
          select: {
            id: true,
            name: true,
            displayName: true,
            profilePhoto: true,
            federationSettings: true
          }
        },
        _count: {
          select: { EventRsvp: true }
        }
      }
    }) as EventListRow[];

    return events.map((event) => toEventListItem(event, viewer?.id));
  }

export async function createEventAction(userId: string, data: z.input<typeof createEventSchema>): Promise<ApiResponse<EventRecord>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }

        const validated = createEventSchema.parse(data);

        if (validated.communityId) {
            const canPostForCommunity = await canManageCommunityEvents(currentUser.data.user, validated.communityId);
            if (!canPostForCommunity) {
                return { success: false, error: await localizeActionMessage('common.forbidden') };
            }
        }

        const event = await prisma.$transaction(async (tx) => {
            const createdEvent = await tx.event.create({
                data: {
                    title: validated.title,
                    description: validated.description,
                    type: validated.isPublic ? 'PUBLIC' : 'PRIVATE',
                    startDate: validated.startDateTime,
                    endDate: validated.endDateTime,
                    location: validated.location,
                    latitude: validated.latitude,
                    longitude: validated.longitude,
                    isOnline: validated.isOnline,
                    onlineLink: validated.onlineLink,
                    capacity: validated.maxAttendees,
                    category: validated.category,
                    hostId: userId,
                    communityId: validated.communityId ?? undefined,
                    status: 'UPCOMING'
                }
            });

            await tx.eventOrganizer.create({
                data: {
                    eventId: createdEvent.id,
                    userId,
                    role: EventRole.HOST
                }
            });

            if (validated.causeIds?.length) {
                await tx.eventSocialCause.createMany({
                    data: validated.causeIds.map((causeId) => ({ eventId: createdEvent.id, causeId })),
                    skipDuplicates: true
                });
            }

            if (validated.rdgIds?.length) {
                await tx.eventRdgTag.createMany({
                    data: validated.rdgIds.map((rdgId) => ({ eventId: createdEvent.id, rdgId })),
                    skipDuplicates: true
                });
            }

            return createdEvent;
        });

        await createAuditLog({
            userId,
            action: AuditAction.CREATE,
            entityType: 'Event',
            entityId: event.id,
            newState: { title: event.title }
        });

        revalidatePath('/events');
        revalidateTag(CACHE_TAG_EVENTS, 'default');
        return { success: true, data: event, message: await localizeActionMessage('event.created') };
    } catch (error) {
    if (isDynamicServerUsageError(error)) {
      throw error;
    }
        if (error instanceof z.ZodError) {
            return { success: false, error: await localizeActionZodError(error, 'common.invalidData') };
        }
        logActionError('Create event error', error);
        return { success: false, error: await localizeActionMessage('common.saveFailed') };
    }
}

// Derive the Prisma event type from the optional isPublic flag (extracted so
// updateEventAction stays under the S3776 cognitive-complexity budget).
// A non-public stored type (COMMUNITY/PRIVATE) is kept when the form submits
// isPublic=false: the edit form only knows public/non-public, so it must not
// silently collapse COMMUNITY to PRIVATE (AUDIT-20261103-014).
function resolveEventType(isPublic: boolean | undefined, storedType?: string | null): 'PUBLIC' | 'COMMUNITY' | 'PRIVATE' | undefined {
  if (isPublic === undefined) return undefined;
  if (isPublic) return 'PUBLIC';
  return storedType === 'COMMUNITY' ? 'COMMUNITY' : 'PRIVATE';
}

// Update type to include coverImage as optional
// URL-bearing update fields validated + normalized before the Prisma write. The
// typed `data` param gives no runtime guard, so without this an evil coverImage
// (https open redirect via the entity-image 302 sink) or a javascript:/data:
// onlineLink would flow straight into Prisma — mirror validateUpdateWebsite
// (AUDIT-20260627-001) for the link and normalizeProfileImages for the image.
// Returns the coverImage value to persist, or a localized error response.
async function validateUpdateEventUrls(
  fields: { onlineLink: unknown; coverImage: string | undefined },
  persistedCoverImage?: string | null,
): Promise<{ success: true; coverImage: string | undefined } | { success: false; error: string }> {
  if (fields.onlineLink !== undefined) {
    const check = createEventSchema.shape.onlineLink.safeParse(fields.onlineLink);
    if (!check.success) {
      return { success: false, error: await localizeActionZodError(check.error, 'common.invalidData') };
    }
  }
  if (fields.coverImage !== undefined) {
    // Grandfathered persisted value (20261117-community-legacy-cover-edit-rejected
    // class): edit forms resubmit the stored remote https cover unchanged — an
    // unchanged, still-https persisted value passes through, anything else new
    // still normalizes or fails closed.
    if (
      typeof persistedCoverImage === 'string'
      && persistedCoverImage !== ''
      && fields.coverImage === persistedCoverImage
      && /^https:\/\//i.test(persistedCoverImage)
    ) {
      return { success: true, coverImage: fields.coverImage };
    }
    try {
      return { success: true, coverImage: await normalizeUploadedImageDataUrl(fields.coverImage, 'cover') };
    } catch (error) {
      if (error instanceof UploadedImageNormalizationError) {
        return { success: false, error: error.message };
      }
      throw error;
    }
  }
  return { success: true, coverImage: undefined };
}

export async function updateEventAction(userId: string, eventId: string, data: Partial<z.input<typeof createEventSchema>> & { coverImage?: string }): Promise<ApiResponse<EventRecord>> {
  try {
    const hasCommunityId = Object.hasOwn(data, 'communityId');
    let communityIdForUpdate: string | null | undefined;
    if (!hasCommunityId) {
      communityIdForUpdate = undefined;
    } else if (typeof data.communityId === 'string' && data.communityId.trim().length === 0) {
      communityIdForUpdate = null;
    } else if (data.communityId === null || data.communityId === undefined || typeof data.communityId === 'string') {
      communityIdForUpdate = data.communityId;
    } else {
      communityIdForUpdate = undefined;
    }
    // Same shaping as relationIdArraySchema's preprocess: keep non-blank strings.
    const toIdList = (value: unknown): string[] | undefined =>
      Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : undefined;
    const causeIdsForUpdate = toIdList(data.causeIds);
    const rdgIdsForUpdate = toIdList(data.rdgIds);

    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }

    const actorUserId = currentUser.data.user.id;
    const canEdit = await canEditEvent(currentUser.data.user, eventId);

        if (!canEdit) {
            return { success: false, error: await localizeActionMessage('common.forbidden') };
        }

        if (communityIdForUpdate) {
            const canPostForCommunity = await canManageCommunityEvents(currentUser.data.user, communityIdForUpdate);
            if (!canPostForCommunity) {
                return { success: false, error: await localizeActionMessage('common.forbidden') };
            }
        }

        const existingCover = await prisma.event.findUnique({ where: { id: eventId }, select: { coverImage: true, type: true } });
        const urls = await validateUpdateEventUrls({ onlineLink: data.onlineLink, coverImage: data.coverImage }, existingCover?.coverImage ?? null);
        if (!urls.success) {
            return { success: false, error: urls.error };
        }
        const event = await prisma.$transaction(async (tx) => {
            const updatedEvent = await tx.event.update({
                where: { id: eventId },
                data: {
                    title: data.title,
                    description: data.description,
                    type: resolveEventType(data.isPublic, existingCover?.type),
                    startDate: data.startDateTime,
                    endDate: data.endDateTime,
                    location: data.location,
                    latitude: data.latitude,
                    longitude: data.longitude,
                    isOnline: data.isOnline,
                    onlineLink: data.onlineLink,
                    capacity: data.maxAttendees,
                    category: data.category,
                    coverImage: urls.coverImage,
                    communityId: communityIdForUpdate,
                }
            });

            if (causeIdsForUpdate) {
                await tx.eventSocialCause.deleteMany({ where: { eventId } });
                if (causeIdsForUpdate.length > 0) {
                    await tx.eventSocialCause.createMany({
                        data: causeIdsForUpdate.map((causeId) => ({ eventId, causeId })),
                        skipDuplicates: true
                    });
                }
            }

            if (rdgIdsForUpdate) {
                await tx.eventRdgTag.deleteMany({ where: { eventId } });
                if (rdgIdsForUpdate.length > 0) {
                    await tx.eventRdgTag.createMany({
                        data: rdgIdsForUpdate.map((rdgId) => ({ eventId, rdgId })),
                        skipDuplicates: true
                    });
                }
            }

            return updatedEvent;
        });

        await createAuditLog({
            userId: actorUserId,
            action: AuditAction.UPDATE,
            entityType: 'Event',
            entityId: event.id,
            newState: {
                title: data.title,
                type: event.type,
                startDate: event.startDate,
                endDate: event.endDate,
                isOnline: event.isOnline,
                capacity: event.capacity,
                category: event.category,
            }
        });

        revalidatePath('/events');
        revalidatePath(`/events/${eventId}`);
        revalidateTag(CACHE_TAG_EVENTS, 'default');
        return { success: true, data: event, message: await localizeActionMessage('event.updated') };
    } catch (error) {
    if (isDynamicServerUsageError(error)) {
      throw error;
    }
        logActionError('Update event error', error);
        return { success: false, error: await localizeActionMessage('common.updateFailed') };
    }
}

export async function deleteEventAction(userId: string, eventId: string): Promise<ApiResponse<null>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data) {
            return { success: false, error: await localizeActionMessage('common.loginRequired') };
        }

    const actorUserId = currentUser.data.user.id;
    const [existing, canEdit] = await Promise.all([
      prisma.event.findUnique({ where: { id: eventId }, select: { title: true } }),
      canEditEvent(currentUser.data.user, eventId),
    ]);

    if (!existing || !canEdit) {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }

    await prisma.event.delete({ where: { id: eventId } });

        await createAuditLog({
            userId: actorUserId,
            action: AuditAction.DELETE,
            entityType: 'Event',
            entityId: eventId,
            previousState: { title: existing.title }
        });

        revalidatePath('/events');
        revalidateTag(CACHE_TAG_EVENTS, 'default');
        return { success: true, data: null, message: await localizeActionMessage('event.deleted') };
    } catch (error) {
    if (isDynamicServerUsageError(error)) {
      throw error;
    }
        logActionError('Delete event error', error);
        return { success: false, error: await localizeActionMessage('common.deleteFailed') };
    }
}

async function isActiveCommunityMember(communityId: string, userId: string): Promise<boolean> {
  const member = await prisma.communityMember.findFirst({
    where: { communityId, userId, status: 'ACTIVE' },
    select: { id: true },
  });
  return member != null;
}

// Visibility for a single event detail read: PUBLIC+APPROVED is open to all;
// COMMUNITY to active members; PRIVATE/unmoderated only to host/organizers/admin.
async function eventVisibleToViewer(
  event: { type: string; moderationStatus: string; hostId: string; communityId: string | null; organizers: Array<{ user: { id: string } }> },
  viewerId: string | null,
  isAdmin: boolean,
): Promise<boolean> {
  if (isAdmin) return true;
  if (event.type === 'PUBLIC' && event.moderationStatus === 'APPROVED') return true;
  if (viewerId == null) return false;
  if (event.hostId === viewerId || event.organizers.some((o) => o.user.id === viewerId)) return true;
  if (event.type !== 'COMMUNITY' || event.communityId == null) return false;
  return isActiveCommunityMember(event.communityId, viewerId);
}

async function fetchEventDetail(eventId: string): Promise<EventDetailRow | null> {
  return (await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: {
        id: true,
        title: true,
        description: true,
        startDate: true,
        endDate: true,
        location: true,
        isOnline: true,
        onlineLink: true,
        capacity: true,
        category: true,
        type: true,
        coverImage: true,
        status: true,
        moderationStatus: true,
        hostId: true,
        communityId: true,
        Community: {
          select: { id: true, name: true, city: true, coverImage: true }
        },
        organizers: {
          select: {
            role: true,
            user: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } }
          },
          orderBy: { createdAt: 'asc' }
        },
        socialCauses: {
          select: { socialCause: { select: { id: true, slug: true, title: true } } }
        },
        rdgTags: {
          select: { RegenerativeGoal: { select: { id: true, key: true, label: true, labelHu: true, category: true } } }
        },
        User_Event_hostIdToUser: {
          select: {
            id: true,
            name: true,
            displayName: true,
            profilePhoto: true,
            federationSettings: true
          }
        },
        EventRsvp: {
          select: {
            id: true,
            status: true,
            User: {
              select: {
                id: true,
                name: true,
                displayName: true,
                profilePhoto: true,
                federationSettings: true
              }
            }
          }
        }
      }
    }) as EventDetailRow | null);
}

export async function getEventAction(eventId: string): Promise<ApiResponse<EventDetailDTO>> {
  try {
    const event = await fetchEventDetail(eventId);
        if (!event) return { success: false, error: await localizeActionMessage('event.notFound') };

        // Visibility gate — a bare `deletedAt:null` read would leak private event detail +
        // the RSVP attendee roster (see eventVisibleToViewer). Otherwise 404.
        const currentUser = await getCurrentUser();
        const viewerId = currentUser.success && currentUser.data ? currentUser.data.user.id : null;
        const isAdmin = currentUser.success && currentUser.data?.user?.isAdmin === true;
        if (!(await eventVisibleToViewer(event, viewerId, isAdmin))) {
            return { success: false, error: await localizeActionMessage('event.notFound') };
        }

        return { success: true, data: toEventDetailDTO(event, viewerId) };
    } catch {
        return { success: false, error: await localizeActionMessage('common.loadFailed') };
    }
}

export async function searchEventsAction(query: string) {
    return getEvents({ search: query });
}

// Resource policy for RSVPs (AUDIT-20261103-013). Returns a message key when the
// RSVP must be refused, else null. Invisible/deleted/unmoderated events answer
// with the generic not-found so existence is not disclosed.
type RsvpEventRow = {
    type: string; moderationStatus: string; hostId: string; communityId: string | null;
    status: string; endDate: Date | null; capacity: number | null; deletedAt: Date | null;
    organizers: Array<{ user: { id: string } }>;
};
type RsvpBlock = 'event.notFound' | 'event.rsvpFailed' | null;

async function rsvpVisibilityBlock(event: RsvpEventRow | null, user: { id: string; isAdmin?: boolean }): Promise<RsvpBlock> {
    if (!event || event.deletedAt != null || event.moderationStatus !== 'APPROVED') return 'event.notFound';
    const visible = await eventVisibleToViewer(event, user.id, user.isAdmin === true);
    return visible ? null : 'event.notFound';
}

function rsvpLifecycleBlock(event: RsvpEventRow): RsvpBlock {
    if (event.status === 'CANCELLED' || event.status === 'ENDED') return 'event.rsvpFailed';
    const ended = event.endDate != null && new Date(event.endDate).getTime() < Date.now();
    return ended ? 'event.rsvpFailed' : null;
}

async function checkRsvpAllowed(
    user: { id: string; isAdmin?: boolean },
    eventId: string,
): Promise<RsvpBlock> {
    const event = (await prisma.event.findUnique({
        where: { id: eventId },
        select: {
            id: true, type: true, moderationStatus: true, hostId: true, communityId: true,
            status: true, endDate: true, capacity: true, deletedAt: true,
            organizers: { select: { user: { select: { id: true } } } },
        },
    })) as RsvpEventRow | null;
    const hidden = await rsvpVisibilityBlock(event, user);
    if (hidden || !event) return hidden;
    return rsvpLifecycleBlock(event);
}

// Atomic capacity gate (§9 event-rsvp-capacity-toctou). The count and the upsert
// run in one transaction behind a row lock on the event (FOR UPDATE, same pattern
// as invite.ts / disputeIssue), so concurrent REGISTERED RSVPs queue and the next
// one always sees the previous commit. Capacity is re-read under the lock (an
// organizer may have changed it). The caller's own existing row is excluded from
// the count so a re-RSVP never counts twice. REGISTERED and ATTENDED rows both consume a seat.
const SEAT_STATUSES: RsvpStatus[] = [RsvpStatus.REGISTERED, RsvpStatus.ATTENDED];
type RsvpUpsertTx = Pick<typeof prisma, 'eventRsvp' | '$queryRaw'>;

async function upsertRsvp(db: Pick<typeof prisma, 'eventRsvp'>, eventId: string, userId: string, status: RsvpStatus) {
    return db.eventRsvp.upsert({
        where: { eventId_userId: { eventId, userId } },
        update: { status },
        create: { eventId, userId, status },
    });
}

async function upsertRsvpWithinCapacity(tx: RsvpUpsertTx, eventId: string, userId: string, status: RsvpStatus) {
    const rows = await tx.$queryRaw<{ capacity: number | null }[]>`
        SELECT capacity FROM "Event" WHERE id = ${eventId} AND "deletedAt" IS NULL FOR UPDATE`;
    if (rows.length === 0) return null;
    const capacity = rows[0].capacity;
    if (capacity != null) {
        const taken = await tx.eventRsvp.count({
            where: { eventId, status: { in: SEAT_STATUSES }, userId: { not: userId } },
        });
        if (taken >= capacity) return null;
    }
    return upsertRsvp(tx, eventId, userId, status);
}

// Self-service allowlist: ATTENDED records attendance and is never self-declared.
// Server actions are directly invokable, so the status is checked at runtime.
const SELF_SERVICE_RSVP_STATUSES: ReadonlySet<string> = new Set(['REGISTERED', 'WAITLISTED', 'CANCELLED']);

export async function rsvpEventAction(userId: string, eventId: string, status: RsvpStatus = RsvpStatus.REGISTERED): Promise<ApiResponse<unknown>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }
        if (!SELF_SERVICE_RSVP_STATUSES.has(status)) {
            return { success: false, error: await localizeActionMessage('event.rsvpFailed') };
        }

        const blocked = await checkRsvpAllowed(currentUser.data.user, eventId);
        if (blocked) return { success: false, error: await localizeActionMessage(blocked) };

        const rsvp = SEAT_STATUSES.includes(status)
            ? await prisma.$transaction((tx) => upsertRsvpWithinCapacity(tx, eventId, userId, status))
            : await upsertRsvp(prisma, eventId, userId, status);
        if (!rsvp) return { success: false, error: await localizeActionMessage('event.rsvpFailed') };
        revalidatePath(`/events/${eventId}`);
        return { success: true, data: rsvp, message: await localizeActionMessage('event.rsvpSuccess') };
    } catch {
        return { success: false, error: await localizeActionMessage('event.rsvpFailed') };
    }
}

export async function cancelEventAction(userId: string, eventId: string): Promise<ApiResponse<null>> {
    try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
      return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    const rsvp = await prisma.eventRsvp.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { id: true }
    });

        if (!rsvp) return { success: false, error: await localizeActionMessage('event.notRegistered') };

        await prisma.eventRsvp.delete({
            where: { eventId_userId: { eventId, userId } }
        });

        revalidatePath(`/events/${eventId}`);
        return { success: true, data: null, message: await localizeActionMessage('event.registrationCancelled') };
    } catch {
        return { success: false, error: await localizeActionMessage('common.operationFailed') };
    }
}

export async function generateIcsAction(event: Record<string, unknown>) {
    const formatDate = (date: Date) => date.toISOString().replaceAll(/[-:]/g, '').split('.')[0] + 'Z';

    const content = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        `DTSTART:${formatDate(new Date(event.startDate as string | number | Date))}`,
        `DTEND:${formatDate(new Date((event.endDate || event.startDate) as string | number | Date))}`,
        `SUMMARY:${event.title}`,
        `DESCRIPTION:${(event.description as string | null) ?? ''}`,
        `LOCATION:${event.location || (event.isOnline ? event.onlineLink : '')}`,
        'END:VEVENT',
        'END:VCALENDAR'
    ].join('\n');

    return { success: true, data: content };
}

/**
 * Get upcoming events for the homepage
 */
export async function getUpcomingEventsAction(limit: number = 10): Promise<ApiResponse<unknown[]>> {
    try {
        const events = await prisma.event.findMany({
            where: {
                deletedAt: null,
                // Public homepage surface — only PUBLIC + APPROVED events (mirror
                // buildEventWhereClause); never surface COMMUNITY/PRIVATE or unmoderated events.
                type: 'PUBLIC',
                moderationStatus: 'APPROVED',
                startDate: {
                    gte: new Date()
                },
                status: {
                    in: [EventStatus.UPCOMING, EventStatus.ONGOING]
                }
            },
            orderBy: {
                startDate: 'asc'
            },
            take: limit,
            select: {
                id: true,
                title: true,
                startDate: true,
                location: true,
                isOnline: true,
                category: true,
                coverImage: true,
                Community: {
                    select: { id: true, name: true }
                },
                User_Event_hostIdToUser: {
                    select: {
                        name: true,
                        displayName: true,
                    }
                }
            }
        });

        const mappedEvents = events.map(e => ({ ...e, host: e.User_Event_hostIdToUser, community: e.Community }));
        return { success: true, data: mappedEvents };
    } catch (error) {
    if (isDynamicServerUsageError(error)) {
      throw error;
    }
        logActionError('Upcoming events fetch error', error);
        return { success: false, error: await localizeActionMessage('event.upcomingFetchFailed') };
    }
}
