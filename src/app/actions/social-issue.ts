'use server';

import { logActionError } from '@/lib/action-logger';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/app/actions/auth';
import { canModerateContent } from '@/lib/permissions';
import { rateLimitAsync } from '@/lib/rate-limit';
import { createAuditLog } from '@/lib/audit';
import { logger } from '@/lib/logger';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import type { SocialIssue, CreateSocialIssueInput, SocialIssueFilters } from '@/types/social-issue';
import type { SocialIssueCategory, IssueScope, IssueSeverity, VerificationLevel, DisputeKind } from '@/lib/prisma';
import {
  DISPUTE_KINDS,
  normalizeDisputeKind,
  normalizeDisputeProposal,
  normalizeDisputeProposalStatus,
  isDisputeResolution,
  statusAfterDisputesCleared,
  isDisputableIssueStatus,
  type OpenDisputeProposal,
  type DisputeKindValue,
  type DisputeProposalInputShape,
} from '@/lib/dispute';
import { assertCanonicalRdgIds } from '@/lib/taxonomy';
import { isHttpUrl } from '@/lib/url-safety';
import { redactHiddenCardFields } from '@/lib/profile-exposure';

import type { ApiResponse } from '@/types/common';

/** Viewer of a read, for the own-card exemption of {@link redactHiddenCardFields}. */
async function currentViewerId(): Promise<string | undefined> {
  const res = await getCurrentUser();
  return res?.success ? res.data?.user?.id : undefined;
}

const createIssueSchema = z.object({
	title: z.string().min(3, 'Title must be at least 3 characters').max(200),
	description: z.string().max(5000).optional(),
	category: z.enum(['ENVIRONMENTAL', 'GOVERNANCE', 'MEDIA', 'EDUCATION', 'ECONOMIC', 'SOCIAL', 'INFRASTRUCTURE', 'HEALTH', 'OTHER']),
	isLocalizable: z.boolean().default(true),
	latitude: z.number().optional(),
	longitude: z.number().optional(),
	locationName: z.string().max(200).optional(),
	scope: z.enum(['LOCAL', 'BIOREGIONAL', 'NATIONAL', 'GLOBAL', 'SYSTEMIC']).optional(),
	severity: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']).default('MODERATE'),
	sources: z.array(z.url().refine(isHttpUrl, 'Only HTTP or HTTPS URLs are allowed')).max(10).optional(),
	relatedRdgs: z.array(z.string()).min(1, 'At least one RDG must be selected').max(10).transform((values): string[] => assertCanonicalRdgIds(values)),
	tags: z.array(z.string()).max(20).optional(),
	leanWastes: z.array(z.string()).max(60).optional(),
	communityId: z.string().optional(),
});

export async function createSocialIssue(data: CreateSocialIssueInput): Promise<ApiResponse<SocialIssue>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const validated = createIssueSchema.parse(data);

    if (validated.communityId) {
      const membership = await prisma.communityMember.findUnique({
        where: {
          communityId_userId: {
            communityId: validated.communityId,
            userId: currentUser.data.user.id,
          },
        },
        select: { status: true },
      });
      if (membership?.status !== 'ACTIVE') {
        return { success: false, error: 'Must be active community member' };
      }
    }

    if (validated.isLocalizable && (!validated.latitude || !validated.longitude)) {
      return { success: false, error: 'Location coordinates required for localizable issues' };
    }

    const issue = await prisma.socialIssue.create({
      data: {
        title: validated.title,
        description: validated.description,
        category: validated.category as SocialIssueCategory,
        isLocalizable: validated.isLocalizable,
        latitude: validated.latitude,
        longitude: validated.longitude,
        locationName: validated.locationName,
        scope: validated.scope as IssueScope,
        severity: validated.severity as IssueSeverity,
        sources: validated.sources || [],
        relatedRdgs: validated.relatedRdgs || [],
        tags: validated.tags || [],
        leanWastes: validated.leanWastes || [],
        createdById: currentUser.data.user.id,
        communityId: validated.communityId,
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        verificationLevel: 'SELF_DECLARED',
      },
      include: {
        _count: { select: { vouches: true, disputes: true } },
      },
    });

    revalidatePath('/map');
    revalidatePath('/social-issues');

    return {
      success: true,
      data: {
        ...issue,
        vouchCount: issue._count.vouches,
        disputeCount: issue._count.disputes,
      } as SocialIssue,
    };
  } catch (error) {
    logActionError('Error creating social issue', error);
    return { success: false, error: 'Failed to create issue' };
  }
}

export async function getSocialIssues(filters?: SocialIssueFilters): Promise<ApiResponse<SocialIssue[]>> {
  try {
    const where: Record<string, unknown> = {
      deletedAt: null,
      status: { not: 'ARCHIVED' },
    };

    if (filters?.category) where.category = filters.category;
    if (filters?.severity) where.severity = filters.severity;
    if (filters?.scope) where.scope = filters.scope;
    if (filters?.status) where.status = filters.status;
    if (filters?.isLocalizable !== undefined) where.isLocalizable = filters.isLocalizable;

    if (filters?.search) {
      where.OR = [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
        { tags: { has: filters.search } },
      ];
    }

  const viewerId = await currentViewerId();
  const issues = await prisma.socialIssue.findMany({
  where,
  orderBy: { createdAt: 'desc' },
  include: {
    _count: { select: { vouches: true, disputes: true } },
    createdBy: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } },
  },
  take: 100,
});

    return {
      success: true,
      data: issues.map((i) => ({
        ...i,
        createdBy: redactHiddenCardFields(i.createdBy, viewerId),
        vouchCount: i._count.vouches,
        disputeCount: i._count.disputes,
      })) as SocialIssue[],
    };
  } catch (error) {
    logActionError('Error fetching social issues', error);
    return { success: false, error: 'Failed to fetch issues' };
  }
}

export async function getSocialIssueById(id: string): Promise<ApiResponse<SocialIssue>> {
  try {
    // Mirror `getSocialIssues` (the list read): a `'use server'` point-read must not
    // resurface soft-deleted (content-deletion contract / right-to-be-forgotten) or ARCHIVED
    // issues by id. `findFirst` (not `findUnique`) so the non-unique visibility filters apply.
    // Same class as `getWeakSignalById` (incident 20260707-server-action-authz-idor-phase2).
    const issue = await prisma.socialIssue.findFirst({
      where: { id, deletedAt: null, status: { not: 'ARCHIVED' } },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        isLocalizable: true,
        latitude: true,
        longitude: true,
        locationName: true,
        scope: true,
        severity: true,
        sources: true,
        relatedRdgs: true,
        tags: true,
        leanWastes: true,
        createdById: true,
        communityId: true,
        status: true,
        visibility: true,
        verificationLevel: true,
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
        _count: { select: { vouches: true, disputes: true } },
        createdBy: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } },
        community: { select: { id: true, name: true } },
        vouches: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } } },
        },
      },
    });

    if (!issue) {
      return { success: false, error: 'Issue not found' };
    }

    const viewerId = await currentViewerId();
    return {
      success: true,
      data: {
        ...issue,
        createdBy: redactHiddenCardFields(issue.createdBy, viewerId),
        vouches: issue.vouches.map((v) => ({ ...v, user: redactHiddenCardFields(v.user, viewerId) })),
        vouchCount: issue._count.vouches,
        disputeCount: issue._count.disputes,
      } as SocialIssue,
    };
  } catch (error) {
    logActionError('Error fetching social issue', error);
    return { success: false, error: 'Failed to fetch issue' };
  }
}

export async function getLocalizableIssues(): Promise<ApiResponse<SocialIssue[]>> {
  return getSocialIssues({ isLocalizable: true, status: 'PUBLISHED' });
}

export async function getSystemicIssues(): Promise<ApiResponse<SocialIssue[]>> {
  return getSocialIssues({ isLocalizable: false });
}

export async function vouchForIssue(issueId: string): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const userId = currentUser.data.user.id;

  const existingVouch = await prisma.issueVouch.findUnique({
    where: { issueId_userId: { issueId, userId } },
    select: { id: true },
  });

    if (existingVouch) {
      return { success: false, error: 'Already vouched for this issue' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.issueVouch.create({
        data: { issueId, userId },
      });

      const vouchCount = await tx.issueVouch.count({ where: { issueId } });

      let newVerificationLevel: VerificationLevel = 'SELF_DECLARED';
      if (vouchCount >= 10) newVerificationLevel = 'COMMUNITY_VERIFIED';
      else if (vouchCount >= 3) newVerificationLevel = 'PEER_VOUCHED';

      if (newVerificationLevel !== 'SELF_DECLARED') {
        await tx.socialIssue.update({
          where: { id: issueId },
          data: { verificationLevel: newVerificationLevel },
        });
      }
    });

    revalidatePath('/map');
    revalidatePath(`/social-issues/${issueId}`);

    return { success: true, data: undefined };
  } catch (error) {
    logActionError('Error vouching for issue', error);
    return { success: false, error: 'Failed to vouch for issue' };
  }
}

export type { DisputeKindValue, DisputeProposalInputShape as DisputeProposalInput } from '@/lib/dispute';

export interface DisputeSummary {
  issueId: string;
  total: number;
  open: number;
  hasOpenProposals: boolean;
  byKind: Record<DisputeKindValue, number>;
  openByKind: Record<DisputeKindValue, number>;
}

// §9 social-issue-dispute-griefing + constructive dedup: serialize per-issue by
// locking the live issue row (FOR UPDATE) and re-checking dedup inside the same
// transaction as the create — mirrors the invite-slot-toctou fix in invite.ts.
// Concurrent same-(user,kind) disputers queue on the row lock, so the second
// always sees the first's committed proposal (no TOCTOU). A concurrent
// soft-delete takes the same row lock, so a dispute can no longer flip DISPUTED
// on a deleted issue either (the deletedAt guard moved into the locked read).
// Dedup stays per (user, issue, kind) on OPEN proposals with no DB-level unique:
// legacy rows predate the kind taxonomy (all backfilled to OTHER/OPEN), so a
// partial unique index would fail to apply on prod duplicates. With the row
// lock serializing writers, the app-level guard is exact, not best-effort.
// The improvement-proposal model changes what dedup means, so there is no
// global per-user threshold to enforce.
// Source-state guard: the status is read under the same lock, so only a disputable
// issue gets a proposal row and the DISPUTED flip (RESOLVED/ARCHIVED stay put).
async function fileProposalInTx(input: {
  issueId: string;
  userId: string;
  reason: string;
  kind: DisputeKind;
  suggestedRevision?: string;
}): Promise<'filed' | 'duplicate' | 'closed' | 'not_found'> {
  const { issueId, userId, reason, kind, suggestedRevision } = input;
  return prisma.$transaction(async (tx) => {
    const live = await tx.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status FROM "SocialIssue" WHERE id = ${issueId} AND "deletedAt" IS NULL FOR UPDATE`;
    if (live.length === 0) return 'not_found' as const;
    if (!isDisputableIssueStatus(live[0].status)) return 'closed' as const;

    const existingOpen = await tx.issueDispute.findFirst({
      where: { issueId, userId, kind, proposalStatus: 'OPEN' },
      select: { id: true },
    });
    if (existingOpen) return 'duplicate' as const;

    await tx.issueDispute.create({ data: { issueId, userId, reason, kind, suggestedRevision } });
    await tx.socialIssue.update({ where: { id: issueId }, data: { status: 'DISPUTED' } });
    return 'filed' as const;
  });
}

async function proposalRefusalMessage(outcome: 'duplicate' | 'closed' | 'not_found'): Promise<string> {
  if (outcome === 'closed') return localizeActionMessage('socialIssue.dispute.issueClosed');
  if (outcome === 'duplicate') return 'You already have an open proposal of this kind on this issue';
  return 'Issue not found';
}

export async function disputeIssue(
  issueId: string,
  reason: string,
  proposal?: DisputeProposalInputShape,
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const userId = currentUser.data.user.id;

    if (!reason || reason.trim().length < 10) {
      return { success: false, error: 'Reason must be at least 10 characters' };
    }

    // Constructive-redesign: typed nature + solution-focused proposal (both optional,
    // so the legacy (issueId, reason) call shape keeps working unchanged).
    // Normalization lives in `@/lib/dispute` to keep this action's McCabe
    // complexity inside the clean-code budget.
    const normalized = normalizeDisputeProposal(proposal);
    if ('error' in normalized) {
      return { success: false, error: normalized.error };
    }
    const { kind, suggestedRevision } = normalized;

    // Griefing bound (reviewmax 2026-12-03 F2): the constructive redesign removed the
    // global per-user threshold, so a single account could flip DISPUTED across many
    // issues unbounded. Per-user throttle on valid proposals only (invalid input
    // does not burn budget); dedup stays per kind.
    const rl = await rateLimitAsync(`dispute_issue_${userId}`, 10, 60 * 60 * 1000);
    if (!rl.success) {
      return { success: false, error: await localizeActionMessage('socialIssue.dispute.tooManyProposals') };
    }

    const disputed = await fileProposalInTx({
      issueId,
      userId,
      reason: reason.trim(),
      kind: kind as DisputeKind,
      suggestedRevision,
    });

    if (disputed !== 'filed') {
      return { success: false, error: await proposalRefusalMessage(disputed) };
    }

    revalidatePath('/map');
    revalidatePath(`/social-issues/${issueId}`);

    return { success: true, data: undefined };
  } catch (error) {
    logActionError('Error disputing issue', error);
    return { success: false, error: 'Failed to dispute issue' };
  }
}

// Derived status read model: per-kind open-proposal counts. The global DISPUTED
// status on the issue is the materialization of `hasOpenProposals`, not a vote.
export async function getIssueDisputeSummary(issueId: string): Promise<ApiResponse<DisputeSummary>> {
  try {
    // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-05-15,@dispute-constructive-redesign) — bounded by single-issue scope (one issue's proposals, kind/status only); a take cap would silently corrupt the derived counts.
    const rows = await prisma.issueDispute.findMany({
      // Live issues only (reviewmax 2026-12-03 F3): a soft-deleted issue reports no proposals.
      where: { issueId, SocialIssue: { deletedAt: null } },
      select: { kind: true, proposalStatus: true },
    });

    const byKind = Object.fromEntries(DISPUTE_KINDS.map((k) => [k, 0])) as Record<
      DisputeKindValue,
      number
    >;
    const openByKind = Object.fromEntries(DISPUTE_KINDS.map((k) => [k, 0])) as Record<
      DisputeKindValue,
      number
    >;
    let open = 0;
    for (const row of rows) {
      const kind = normalizeDisputeKind(row.kind);
      const status = normalizeDisputeProposalStatus(row.proposalStatus);
      byKind[kind] += 1;
      if (status === 'OPEN') {
        open += 1;
        openByKind[kind] += 1;
      }
    }

    return {
      success: true,
      data: { issueId, total: rows.length, open, hasOpenProposals: open > 0, byKind, openByKind },
    };
  } catch (error) {
    logActionError('Error loading dispute summary', error);
    return { success: false, error: 'Failed to load dispute summary' };
  }
}

type ResolveTxResult = 'not_found' | 'already_resolved' | { issueStatusCleared: boolean };

// Resolves one OPEN improvement proposal and recomputes the issue's DISPUTED
// materialization (DISPUTED <=> at least one OPEN proposal). Serialized per issue by
// the same FOR UPDATE row lock `disputeIssue` takes, so a concurrent new proposal and
// a concurrent last-proposal resolution cannot interleave into a stale DISPUTED flag.
async function resolveProposalInTx(
  proposalId: string,
  issueId: string,
  resolution: 'ACCEPTED' | 'DECLINED',
): Promise<ResolveTxResult> {
  return prisma.$transaction(async (tx) => {
    const live = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "SocialIssue" WHERE id = ${issueId} AND "deletedAt" IS NULL FOR UPDATE`;
    if (live.length === 0) return 'not_found' as const;

    // Only an OPEN proposal can be resolved; the status predicate in the write makes
    // a second resolution a no-op (count 0) rather than a silent overwrite.
    const moved = await tx.issueDispute.updateMany({
      where: { id: proposalId, issueId, proposalStatus: 'OPEN' },
      data: { proposalStatus: resolution, resolvedAt: new Date() },
    });
    if (moved.count === 0) return 'already_resolved' as const;

    const remainingOpen = await tx.issueDispute.count({ where: { issueId, proposalStatus: 'OPEN' } });
    if (remainingOpen > 0) return { issueStatusCleared: false };

    // Status predicate: never clobber RESOLVED/ARCHIVED (or an already-cleared) issue.
    const cleared = await tx.socialIssue.updateMany({
      where: { id: issueId, status: 'DISPUTED' },
      data: { status: statusAfterDisputesCleared() },
    });
    return { issueStatusCleared: cleared.count > 0 };
  });
}

function isValidResolutionInput(proposalId: unknown, resolution: unknown): boolean {
  return typeof proposalId === 'string' && proposalId.length > 0 && isDisputeResolution(resolution);
}

// Loads the proposal and applies the authz rule: issue author or content moderator only;
// everyone else gets the localized forbidden error. Soft-deleted issues read as not found.
async function loadAuthorizedProposal(
  proposalId: string,
  actor: { id: string; isAdmin?: boolean; isModerator?: boolean },
) {
  const proposal = await prisma.issueDispute.findUnique({
    where: { id: proposalId },
    select: {
      id: true,
      issueId: true,
      kind: true,
      SocialIssue: { select: { createdById: true, deletedAt: true } },
    },
  });
  if (!proposal || proposal.SocialIssue.deletedAt) {
    return { error: 'Proposal not found' };
  }
  if (proposal.SocialIssue.createdById !== actor.id && !canModerateContent(actor)) {
    return { error: await localizeActionMessage('common.forbidden') };
  }
  return { proposal };
}

export async function resolveDisputeProposal(
  proposalId: string,
  resolution: 'ACCEPTED' | 'DECLINED',
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }
    const actor = currentUser.data.user;

    if (!isValidResolutionInput(proposalId, resolution)) {
      return { success: false, error: 'Invalid proposal resolution' };
    }

    const loaded = await loadAuthorizedProposal(proposalId, actor);
    if ('error' in loaded) {
      return { success: false, error: loaded.error };
    }
    const proposal = loaded.proposal;

    // Same throttle family as `disputeIssue`; spent only by authorized actors.
    const rl = await rateLimitAsync(`dispute_resolve_${actor.id}`, 30, 60 * 60 * 1000);
    if (!rl.success) {
      return { success: false, error: await localizeActionMessage('socialIssue.dispute.tooManyResolutions') };
    }

    const outcome = await resolveProposalInTx(proposal.id, proposal.issueId, resolution);
    if (outcome === 'not_found') {
      return { success: false, error: 'Proposal not found' };
    }
    if (outcome === 'already_resolved') {
      return { success: false, error: 'Proposal is already resolved' };
    }

    await createAuditLog({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'IssueDispute',
      entityId: proposal.id,
      previousState: { proposalStatus: 'OPEN' },
      newState: { proposalStatus: resolution },
      metadata: {
        operation: 'dispute.resolve',
        issueId: proposal.issueId,
        kind: proposal.kind,
        issueDisputedCleared: outcome.issueStatusCleared,
        actorIsAuthor: proposal.SocialIssue.createdById === actor.id,
      },
    });
    logger.info({
      msg: 'Dispute proposal resolved',
      action: 'resolveDisputeProposal',
      proposalId: proposal.id,
      issueId: proposal.issueId,
      resolution,
      actorId: actor.id,
      issueDisputedCleared: outcome.issueStatusCleared,
    });

    revalidatePath('/map');
    revalidatePath(`/social-issues/${proposal.issueId}`);

    return { success: true, data: undefined };
  } catch (error) {
    logActionError('Error resolving dispute proposal', error);
    return { success: false, error: 'Failed to resolve proposal' };
  }
}

// Read model for the resolver UI: OPEN proposals plus whether the viewer may resolve
// them. Non-resolvers (and anonymous viewers) get `canResolve:false` and NO rows, so
// proposer-written reasons are not exposed beyond author + moderators.
export async function getResolvableDisputeProposals(
  issueId: string,
): Promise<ApiResponse<{ canResolve: boolean; proposals: OpenDisputeProposal[] }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: true, data: { canResolve: false, proposals: [] } };
    }
    const actor = currentUser.data.user;

    const issue = await prisma.socialIssue.findFirst({
      where: { id: issueId, deletedAt: null },
      select: { createdById: true },
    });
    if (!issue || (issue.createdById !== actor.id && !canModerateContent(actor))) {
      return { success: true, data: { canResolve: false, proposals: [] } };
    }

    // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-05-15,@dispute-proposal-resolution-flow) — bounded by single-issue scope and OPEN status; a take cap would hide proposals that must be resolved.
    const rows = await prisma.issueDispute.findMany({
      where: { issueId, proposalStatus: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, kind: true, reason: true, suggestedRevision: true, createdAt: true },
    });
    return {
      success: true,
      data: {
        canResolve: true,
        proposals: rows.map((row) => ({ ...row, kind: normalizeDisputeKind(row.kind) })),
      },
    };
  } catch (error) {
    logActionError('Error loading resolvable dispute proposals', error);
    return { success: false, error: 'Failed to load proposals' };
  }
}

const updateIssueSchema = z.object({
	title: z.string().min(3, 'Title must be at least 3 characters').max(200),
	description: z.string().max(5000).optional(),
	category: z.enum(['ENVIRONMENTAL', 'GOVERNANCE', 'MEDIA', 'EDUCATION', 'ECONOMIC', 'SOCIAL', 'INFRASTRUCTURE', 'HEALTH', 'OTHER']),
	isLocalizable: z.boolean().default(true),
	latitude: z.number().optional(),
	longitude: z.number().optional(),
	locationName: z.string().max(200).optional(),
	scope: z.enum(['LOCAL', 'BIOREGIONAL', 'NATIONAL', 'GLOBAL', 'SYSTEMIC']).optional(),
	severity: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']).default('MODERATE'),
	sources: z.array(z.url().refine(isHttpUrl, 'Only HTTP or HTTPS URLs are allowed')).max(10).optional(),
	relatedRdgs: z.array(z.string()).min(1, 'At least one RDG must be selected').max(10).transform((values): string[] => assertCanonicalRdgIds(values)),
	tags: z.array(z.string()).max(20).optional(),
	leanWastes: z.array(z.string()).max(60).optional(),
});

export async function updateSocialIssue(id: string, data: CreateSocialIssueInput): Promise<ApiResponse<SocialIssue>> {
	try {
		const currentUser = await getCurrentUser();
		if (!currentUser.success || !currentUser.data) {
			return { success: false, error: 'Unauthorized' };
		}

		const existing = await prisma.socialIssue.findUnique({
			where: { id },
			select: { createdById: true, deletedAt: true },
		});

		if (!existing || existing.deletedAt) {
			return { success: false, error: 'Issue not found' };
		}

		if (existing.createdById !== currentUser.data.user.id && !canModerateContent(currentUser.data.user)) {
			return { success: false, error: 'Not authorized to edit this issue' };
		}

		const validated = updateIssueSchema.parse(data);

		if (validated.isLocalizable && (!validated.latitude || !validated.longitude)) {
			return { success: false, error: 'Location coordinates required for localizable issues' };
		}

		const issue = await prisma.socialIssue.update({
			where: { id },
			data: {
				title: validated.title,
				description: validated.description,
				category: validated.category as SocialIssueCategory,
				isLocalizable: validated.isLocalizable,
				latitude: validated.latitude,
				longitude: validated.longitude,
				locationName: validated.locationName,
				scope: validated.scope as IssueScope,
				severity: validated.severity as IssueSeverity,
				sources: validated.sources || [],
				relatedRdgs: validated.relatedRdgs || [],
				tags: validated.tags || [],
				leanWastes: validated.leanWastes || [],
			},
			include: {
				_count: { select: { vouches: true, disputes: true } },
			},
		});

		revalidatePath('/map');
		revalidatePath('/social-issues');
		revalidatePath(`/social-issues/${id}`);

		return {
			success: true,
			data: {
				...issue,
				vouchCount: issue._count.vouches,
				disputeCount: issue._count.disputes,
			} as SocialIssue,
		};
	} catch (error) {
		logActionError('Error updating social issue', error);
		return { success: false, error: 'Failed to update issue' };
	}
}

export async function deleteSocialIssue(id: string): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const issue = await prisma.socialIssue.findUnique({
      where: { id },
      select: { createdById: true },
    });

    if (!issue) {
      return { success: false, error: 'Issue not found' };
    }

    if (issue.createdById !== currentUser.data.user.id && !canModerateContent(currentUser.data.user)) {
      return { success: false, error: 'Not authorized to delete this issue' };
    }

    await prisma.socialIssue.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    revalidatePath('/map');
    revalidatePath('/social-issues');

    return { success: true, data: undefined };
  } catch (error) {
    logActionError('Error deleting social issue', error);
    return { success: false, error: 'Failed to delete issue' };
  }
}
