'use server';
import { flattenError } from 'zod';
import { revalidateTag } from 'next/cache';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import {
  createContributionOfferSchema,
  createContributionRequestSchema,
  submitContributionFeedbackSchema,
  contributionTypeEnum,
  type CreateContributionOfferInput,
  type CreateContributionRequestInput,
  type SubmitContributionFeedbackInput,
} from '@/lib/validations/contribute';
import {
  CACHE_TAG_CONTRIBUTION_OFFERS,
  CACHE_TAG_CONTRIBUTION_REQUESTS,
  contributionConnectionTag,
} from '@/lib/cache-tags';
import { isMatchable } from '@/lib/matchmaking/availabilityFilter';
import type { ApiResponse } from '@/types/modalities';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import { getAudienceOfferOwnerWhereInput } from '@/lib/public-member-eligibility';
import { runAction } from '@/lib/server-action-wrapper';
import { forwardReciprocityNotificationText } from '@/lib/forward-reciprocity-notification';

// ─────────────────────────────────────────
// OFFER CRUD
// ─────────────────────────────────────────

export async function createContributionOfferAction(
  input: CreateContributionOfferInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createContributionOfferAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = createContributionOfferSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const offer = await prisma.contributionOffer.create({
    data: { ...parsed.data, offererId: auth.data.id },
    select: { id: true },
  });

  revalidateTag(CACHE_TAG_CONTRIBUTION_OFFERS, 'default');
  return { success: true, data: offer };
  });
}

export async function editContributionOfferAction(
  id: string,
  input: Partial<CreateContributionOfferInput>,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('editContributionOfferAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const offer = await prisma.contributionOffer.findUnique({
    where: { id },
    select: { offererId: true },
  });
  if (!offer || offer.offererId !== auth.data.id) return { success: false, error: 'Not found' };

  // Validate edits with the same field rules as create (partial: only the sent fields).
  // Without this, an edit could persist values create would reject (empty/over-long/invalid enum).
  const parsed = createContributionOfferSchema.partial().safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  await prisma.contributionOffer.update({ where: { id }, data: parsed.data });

  revalidateTag(CACHE_TAG_CONTRIBUTION_OFFERS, 'default');
  return { success: true, data: { id } };
  });
}

export async function archiveContributionOfferAction(id: string): Promise<ApiResponse<void>> {
  return runAction('archiveContributionOfferAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const offer = await prisma.contributionOffer.findUnique({
    where: { id },
    select: { offererId: true },
  });
  if (!offer || offer.offererId !== auth.data.id) return { success: false, error: 'Not found' };

  await prisma.contributionOffer.update({ where: { id }, data: { isArchived: true } });

  revalidateTag(CACHE_TAG_CONTRIBUTION_OFFERS, 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// REQUEST CRUD
// ─────────────────────────────────────────

export async function createContributionRequestAction(
  input: CreateContributionRequestInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createContributionRequestAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = createContributionRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const request = await prisma.contributionRequest.create({
    data: { ...parsed.data, requesterId: auth.data.id },
    select: { id: true },
  });

  revalidateTag(CACHE_TAG_CONTRIBUTION_REQUESTS, 'default');
  return { success: true, data: request };
  });
}

export async function withdrawContributionRequestAction(id: string): Promise<ApiResponse<void>> {
  return runAction('withdrawContributionRequestAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const request = await prisma.contributionRequest.findUnique({
    where: { id },
    select: { requesterId: true },
  });
  if (!request || request.requesterId !== auth.data.id) return { success: false, error: 'Not found' };

  await prisma.contributionRequest.update({ where: { id }, data: { isWithdrawn: true } });

  revalidateTag(CACHE_TAG_CONTRIBUTION_REQUESTS, 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// CONNECTION CRUD
// ─────────────────────────────────────────

export async function createContributionConnectionAction(
  offerId: string,
  requestId: string,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createContributionConnectionAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  // Verify the request belongs to the authenticated user
  const request = await prisma.contributionRequest.findUnique({
    where: { id: requestId },
    select: { requesterId: true, isWithdrawn: true },
  });
  if (!request || request.requesterId !== auth.data.id) return { success: false, error: 'Not found' };
  if (request.isWithdrawn) return { success: false, error: 'Request has been withdrawn' };

  // Verify offer is not archived and offerer is available
  const offer = await prisma.contributionOffer.findUnique({
    where: { id: offerId },
    select: {
      offererId: true,
      isArchived: true,
      offerer: { select: { functionalProfile: { select: { availabilityMode: true } } } },
    },
  });
  if (!offer || offer.isArchived) return { success: false, error: 'Offer not found or archived' };

  // Availability gate
  const offererMode = offer.offerer.functionalProfile?.availabilityMode ?? 'DELIVERING';
  if (!isMatchable(offererMode)) {
    return { success: false, error: 'Contributor is currently not available for new connections' };
  }

  // Reject a duplicate live connection for the same (offer, request) pair so a requester
  // cannot spam the offerer with repeated CONTRIBUTION_MATCH notifications (reviewmax F2).
  // Terminal (COMPLETED/CANCELLED) connections do not block a fresh attempt.
  const existing = await prisma.contributionConnection.findFirst({
    where: { offerId, requestId, status: { in: ['PENDING', 'ACTIVE'] } },
    select: { id: true },
  });
  if (existing) {
    return { success: false, error: 'A connection already exists for this request and offer' };
  }

  // Connection create + offerer notification must be atomic (AUDIT-20260612-010).
  const connection = await prisma.$transaction(async (tx) => {
    const created = await tx.contributionConnection.create({
      data: { offerId, requestId, status: 'PENDING' },
      select: { id: true },
    });

    // Notify the offerer
    await tx.notification.create({
      data: {
        userId: offer.offererId,
        type: 'CONTRIBUTION_MATCH',
        title: 'Someone wants your contribution',
        message: 'A new connection request has been made for your contribution offer.',
        link: '/contribute/connections',
      },
    });

    return created;
  });

  revalidateTag(contributionConnectionTag(connection.id), 'default');
  return { success: true, data: connection };
  });
}

export async function acceptContributionConnectionAction(id: string): Promise<ApiResponse<void>> {
  return runAction('acceptContributionConnectionAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

const connection = await prisma.contributionConnection.findUnique({
		where: { id },
		select: {
			id: true,
			status: true,
			offer: { select: { offererId: true } },
		},
	});
  if (!connection || connection.offer.offererId !== auth.data.id) {
    return { success: false, error: 'Not found' };
  }

  // State-transition guard: only a PENDING connection can be accepted (reviewmax F1).
  // The client hides the Accept button off PENDING, but 'use server' actions are directly
  // invokable, so the source state must be enforced here — not only the actor.
  if (connection.status !== 'PENDING') {
    return { success: false, error: 'Only a pending connection can be accepted' };
  }

  await prisma.contributionConnection.update({ where: { id }, data: { status: 'ACTIVE' } });

  revalidateTag(contributionConnectionTag(id), 'default');
  return { success: true, data: undefined };
  });
}

/**
 * Completion requires feedback to be submitted first — action fails without it.
 * This is structural enforcement, not optional.
 */
export async function completeContributionConnectionAction(
  id: string,
): Promise<ApiResponse<void>> {
  return runAction('completeContributionConnectionAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

const connection = await prisma.contributionConnection.findUnique({
		where: { id },
		select: {
			id: true,
			status: true,
			offer: { select: { offererId: true } },
			request: { select: { requesterId: true } },
			feedback: { select: { id: true } },
		},
	});
  if (!connection) return { success: false, error: 'Not found' };

  const isOfferer = connection.offer.offererId === auth.data.id;
  const isRequester = connection.request.requesterId === auth.data.id;
  if (!isOfferer && !isRequester) return { success: false, error: 'Unauthorized' };

  // State-transition guard: only an ACTIVE connection can be completed (reviewmax F1).
  // Without this, a requester could bypass the offerer's accept step entirely
  // (PENDING → submitFeedback → complete) or re-complete a terminal connection.
  if (connection.status !== 'ACTIVE') {
    return { success: false, error: 'Only an active connection can be completed' };
  }

  // Structural gate: feedback must exist before completing
  if (!connection.feedback) {
    return {
      success: false,
      error: 'A public reflection is required before marking this connection complete',
    };
  }

  const reciprocity = await forwardReciprocityNotificationText(connection.request.requesterId, 'carry');

  // Status transition + reciprocity notification must be atomic (AUDIT-20260612-010).
  await prisma.$transaction(async (tx) => {
    await tx.contributionConnection.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    // Forward reciprocity prompt for requester
    await tx.notification.create({
      data: {
        userId: connection.request.requesterId,
        type: 'FORWARD_RECIPROCITY_PROMPT',
        title: reciprocity.title,
        link: '/contribute/offer/new',
      },
    });
  });

  revalidateTag(contributionConnectionTag(id), 'default');
  return { success: true, data: undefined };
  });
}

export async function cancelContributionConnectionAction(id: string): Promise<ApiResponse<void>> {
  return runAction('cancelContributionConnectionAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

const connection = await prisma.contributionConnection.findUnique({
		where: { id },
		select: {
			id: true,
			status: true,
			offer: { select: { offererId: true } },
			request: { select: { requesterId: true } },
		},
	});
	if (!connection) return { success: false, error: 'Not found' };

	if (
		connection.offer.offererId !== auth.data.id &&
		connection.request.requesterId !== auth.data.id
	) {
    return { success: false, error: 'Unauthorized' };
  }

  // State-transition guard: only a live (PENDING/ACTIVE) connection can be cancelled
  // (reviewmax F1). Terminal states (COMPLETED/CANCELLED) are immutable — cancelling a
  // COMPLETED connection would otherwise silently leave a stale completedAt.
  if (connection.status !== 'PENDING' && connection.status !== 'ACTIVE') {
    return { success: false, error: 'Only a pending or active connection can be cancelled' };
  }

  await prisma.contributionConnection.update({ where: { id }, data: { status: 'CANCELLED' } });

  revalidateTag(contributionConnectionTag(id), 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// FEEDBACK
// ─────────────────────────────────────────

export async function submitContributionFeedbackAction(
  input: SubmitContributionFeedbackInput,
): Promise<ApiResponse<void>> {
  return runAction('submitContributionFeedbackAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = submitContributionFeedbackSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

const connection = await prisma.contributionConnection.findUnique({
		where: { id: parsed.data.connectionId },
		select: {
			id: true,
			status: true,
			request: { select: { requesterId: true } },
			feedback: { select: { id: true } },
		},
	});
  if (!connection) return { success: false, error: 'Connection not found' };

  // Only the requester can submit the public reflection
  if (connection.request.requesterId !== auth.data.id) {
    return { success: false, error: 'Only the person who requested can submit feedback' };
  }

  // State-transition guard: a reflection can only be attached to an ACTIVE connection
  // (reviewmax F1). The client only surfaces the reflection prompt on ACTIVE; enforcing it
  // here closes the accept-bypass (feedback on a PENDING connection was previously allowed).
  if (connection.status !== 'ACTIVE') {
    return { success: false, error: 'Feedback can only be submitted on an active connection' };
  }

  if (connection.feedback) return { success: false, error: 'Feedback already submitted' };

  await prisma.contributionFeedback.create({
    data: {
      connectionId: parsed.data.connectionId,
      publicReflection: parsed.data.publicReflection,
    },
  });

  revalidateTag(contributionConnectionTag(parsed.data.connectionId), 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// QUERIES
// ─────────────────────────────────────────

export async function getContributionOffersAction(filters?: {
  type?: string;
  domain?: string;
}) {
// An unvalidated `type` string must never reach Prisma: unknown values are dropped
// (defensive ignore) so a bad query param cannot cause a runtime enum rejection.
const validType = filters?.type ? contributionTypeEnum.safeParse(filters.type) : null;
// Anonymous callers only see PUBLIC-profile owners (AUDIT-20261103-021).
const viewer = await getCurrentUser();
const isAuthenticated = viewer.success && !!viewer.data;
const rows = await prisma.contributionOffer.findMany({
		where: {
			isArchived: false,
			...(validType?.success ? { type: validType.data } : {}),
			...(filters?.domain ? { domain: { contains: filters.domain, mode: 'insensitive' } } : {}),
			offerer: getAudienceOfferOwnerWhereInput(isAuthenticated, viewer.success ? viewer.data?.id : undefined),
		},
select: {
id: true,
type: true,
domain: true,
targetAudience: true,
impactType: true,
timeCommitment: true,
format: true,
availability: true,
prerequisites: true,
isArchived: true,
createdAt: true,
offerer: {
select: {
id: true,
name: true,
displayName: true,
profilePhoto: true,
archetypes: true,
federationSettings: true,
functionalProfile: { select: { availabilityMode: true } },
},
},
_count: { select: { connections: true } },
},
orderBy: { createdAt: 'desc' },
take: 50,
});
return rows.map((r) => ({ ...r, offerer: redactHiddenCardFields(r.offerer, viewer.success ? viewer.data?.id : undefined) }));
}

export async function getMyContributionConnectionsAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return [];

  const connections = await prisma.contributionConnection.findMany({
  where: {
    OR: [
      { offer: { offererId: auth.data.id } },
      { request: { requesterId: auth.data.id } },
    ],
  },
  take: 50,
  select: {
id: true,
status: true,
completedAt: true,
createdAt: true,
updatedAt: true,
offer: {
select: {
id: true,
type: true,
domain: true,
offerer: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } }
}
},
request: {
select: {
id: true,
type: true,
whatNeeded: true,
requester: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } }
}
},
feedback: { select: { id: true, publicReflection: true } },
},
orderBy: { updatedAt: 'desc' },
});

return connections.map((connection) => ({
...connection,
offer: connection.offer && { ...connection.offer, offerer: redactHiddenCardFields(connection.offer.offerer, auth.data.id) },
request: connection.request && { ...connection.request, requester: redactHiddenCardFields(connection.request.requester, auth.data.id) },
currentUserId: auth.data.id,
}));
}

export async function getContributionOfferByIdAction(id: string) {
	const viewer = await getCurrentUser();
	const isAuthenticated = viewer.success && !!viewer.data;
	const rows = await prisma.contributionOffer.findFirst({
		where: { id, isArchived: false, offerer: getAudienceOfferOwnerWhereInput(isAuthenticated, viewer.success ? viewer.data?.id : undefined) },
select: {
id: true,
type: true,
domain: true,
targetAudience: true,
impactType: true,
timeCommitment: true,
format: true,
availability: true,
prerequisites: true,
isArchived: true,
createdAt: true,
offerer: {
select: {
id: true,
name: true,
displayName: true,
profilePhoto: true,
archetypes: true,
federationSettings: true,
functionalProfile: { select: { availabilityMode: true } },
},
},
},
});
return rows ? { ...rows, offerer: redactHiddenCardFields(rows.offerer, viewer.success ? viewer.data?.id : undefined) } : rows;
}

export async function getMyContributionOffersAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return [];

  return prisma.contributionOffer.findMany({
  where: { offererId: auth.data.id },
  take: 50,
  select: {
id: true,
type: true,
domain: true,
targetAudience: true,
impactType: true,
timeCommitment: true,
format: true,
availability: true,
prerequisites: true,
isArchived: true,
createdAt: true,
},
orderBy: { createdAt: 'desc' },
});
}

export async function getMyContributionRequestsAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return [];

  return prisma.contributionRequest.findMany({
    where: { requesterId: auth.data.id, isWithdrawn: false },
    select: {
      id: true,
      type: true,
      whatNeeded: true,
      alreadyTried: true,
      willDoWith: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
