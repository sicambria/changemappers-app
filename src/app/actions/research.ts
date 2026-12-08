'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { flattenError, type z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { runAction } from '@/lib/server-action-wrapper';
import { initiativeTag } from '@/lib/cache-tags';
import { isPrismaUniqueConstraintError } from '@/lib/auth-schemas';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import {
  createResearchMissionSchema,
  updateResearchMissionSchema,
  transitionResearchMissionSchema,
  inviteResearchMemberSchema,
  findingSchema,
  researchLinkSchema,
  publicSlugSchema,
  generativeAnswerSchema,
} from '@/lib/validations/research';
import type { ApiResponse } from '@/types/modalities';

const FLOW = ['FRAMING', 'CONVENING', 'EXPLORING', 'TESTING', 'SYNTHESIZING', 'DECIDING', 'ACTING', 'FOLLOWING_UP', 'CLOSED'] as const;
const INVITATION_TTL_MS = 14 * 86400000;
const SAFETY_GATED_STAGES = new Set(['TESTING', 'SYNTHESIZING', 'DECIDING', 'ACTING', 'FOLLOWING_UP']);
const GENERATIVE_FIELDS = {
  capabilityGained: ['capabilityGained', 'capabilityGainedPublishedAt'],
  whatShouldContinue: ['whatShouldContinue', 'whatShouldContinuePublishedAt'],
  adaptationForOthers: ['adaptationForOthers', 'adaptationForOthersPublishedAt'],
} as const;

type MissionAccess = { id: string; initiativeId: string; createdById: string };
type SafetyFields = { consentConfirmed: boolean | null; privacyRisk: boolean | null; harmRisk: boolean | null; powerPressureRisk: boolean | null; riskResolution: string | null };
function hasUnresolvedSafety(mission: SafetyFields) {
  return mission.consentConfirmed !== true || mission.privacyRisk === null || mission.harmRisk === null || mission.powerPressureRisk === null || ((mission.privacyRisk || mission.harmRisk || mission.powerPressureRisk) && !mission.riskResolution);
}
function permittedLifecycleTransition(from: string, to: string, hasReason: boolean) {
  if (from === 'CLOSED') return false;
  if (to === 'CLOSED') return hasReason;
  const fromIndex = FLOW.indexOf(from as typeof FLOW[number]);
  const toIndex = FLOW.indexOf(to as typeof FLOW[number]);
  if (toIndex === fromIndex + 1) return true;
  return toIndex < fromIndex && hasReason;
}
function transitionError(current: SafetyFields & { status: string }, next: string, reason?: string) {
  if (!permittedLifecycleTransition(current.status, next, Boolean(reason?.trim()))) return 'Provide a valid next stage or a reason to return to an earlier stage. Closed missions are final.';
  if (SAFETY_GATED_STAGES.has(next) && hasUnresolvedSafety(current)) return 'Complete the safety checks and resolve any identified risk before this stage.';
  return null;
}
type PublicMission = SafetyFields & { question: string; publicSlug: string | null; status: string };
function prepareMissionPublication(mission: PublicMission, publish: boolean, requestedSlug?: string) {
  if (!publish) return { publishedAt: null, publicSlug: null };
  if (mission.status === 'CLOSED' || hasUnresolvedSafety(mission)) return { error: 'Complete safety checks and address risks before publishing.' };
  const generatedSlug = `${mission.question.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/(^-|-$)/g, '').slice(0, 68)}-${crypto.randomUUID().slice(0, 8)}`;
  const parsedSlug = publicSlugSchema.safeParse(requestedSlug ?? mission.publicSlug ?? generatedSlug);
  if (!parsedSlug.success) return { error: 'Invalid public URL' };
  return { publishedAt: new Date(), publicSlug: parsedSlug.data };
}
function updatePublicationError(mission: SafetyFields & { status: string }, publish: boolean, hasConsent: boolean) {
  if (!publish) return null;
  if (!hasConsent) return 'The author must opt in before a coordinator can publish this update.';
  if (mission.status === 'CLOSED' || hasUnresolvedSafety(mission)) return 'Complete safety checks and address risks before publishing.';
  return null;
}
function generativePublicationError(mission: SafetyFields & { status: string }, answer: string | null, publish: boolean) {
  if (!publish) return null;
  if (!answer) return 'Write this answer before publishing it.';
  if (mission.status === 'CLOSED' || hasUnresolvedSafety(mission)) return 'Complete safety checks and address risks before publishing.';
  return null;
}
async function ownerCanManage(missionId: string, userId: string): Promise<MissionAccess | null> {
  const mission = await prisma.researchMission.findUnique({ where: { id: missionId }, select: { id: true, initiativeId: true, initiative: { select: { createdById: true } } } });
  if (!mission) return null;
  if (mission.initiative.createdById === userId) return { id: mission.id, initiativeId: mission.initiativeId, createdById: mission.initiative.createdById };
  const coordinator = await prisma.initiativeRole.findFirst({ where: { initiativeId: mission.initiativeId, userId, roleType: 'COORDINATOR', leftAt: null }, select: { id: true } });
  return coordinator ? { id: mission.id, initiativeId: mission.initiativeId, createdById: mission.initiative.createdById } : null;
}

export async function createResearchMissionAction(input: unknown): Promise<ApiResponse<{ id: string }>> {
  return runAction('createResearchMissionAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = createResearchMissionSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const result = await prisma.$transaction(async (tx) => {
      const initiative = await tx.initiative.findFirst({ where: { id: parsed.data.initiativeId, OR: [{ createdById: auth.data.id }, { roles: { some: { userId: auth.data.id, roleType: 'COORDINATOR', leftAt: null } } }] }, select: { id: true } });
      if (!initiative) return null;
      const existing = await tx.researchMission.findUnique({ where: { initiativeId: initiative.id }, select: { id: true } });
      if (existing) throw new Error('This Initiative already has a research mission.');
      const mission = await tx.researchMission.create({ data: parsed.data, select: { id: true } });
      return mission;
    });
    if (!result) return { success: false, error: 'Select an existing Initiative you manage.' };
    revalidateTag(initiativeTag(parsed.data.initiativeId), 'default');
    revalidatePath('/research');
    return { success: true, data: { id: result.id } };
  });
}

export async function updateResearchMissionAction(input: unknown): Promise<ApiResponse<void>> {
  return runAction('updateResearchMissionAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = updateResearchMissionSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const { missionId, ...data } = parsed.data;
    // §9 cohort-review-f1-f7-residuals R2: read-then-update retraction runs in a
    // single transaction (matches the create-action pattern). This narrows the
    // concurrent-safety-edit window but is not serializable: no row lock, and
    // the ownerCanManage check above stays outside the tx (residual TOCTOU out
    // of scope). Cache revalidations stay outside the tx (no side effects in tx).
    const outcome = await prisma.$transaction(async (tx) => {
      const current = await tx.researchMission.findUnique({ where: { id: missionId }, select: { publicSlug: true, publishedAt: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true } });
      if (!current) return { status: 'not-found' as const };
      // Fail closed: a safety edit that invalidates the publication predicate retracts the public page atomically.
      const retract = Boolean(current.publishedAt) && hasUnresolvedSafety({ ...current, ...data, riskResolution: data.riskResolution ?? current.riskResolution }); // SAFE: data comes from updateResearchMissionSchema.safeParse above.
      await tx.researchMission.update({ where: { id: missionId }, data: retract ? { ...data, publishedAt: null } : data });
      return { status: 'ok' as const, current };
    });
    if (outcome.status === 'not-found') return { success: false, error: 'Not found' };
    const { current } = outcome;
    if (current.publicSlug) revalidatePath(`/research/${current.publicSlug}`);
    revalidateTag(initiativeTag(access.initiativeId), 'default');
    revalidatePath(`/research/manage/${missionId}`);
    return { success: true, data: undefined };
  });
}

export async function transitionResearchMissionAction(input: unknown): Promise<ApiResponse<void>> {
  return runAction('transitionResearchMissionAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = transitionResearchMissionSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const current = await prisma.researchMission.findUnique({ where: { id: parsed.data.missionId }, select: { id: true, status: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true } });
    if (!current) return { success: false, error: 'Not found' };
    const error = transitionError(current, parsed.data.status, parsed.data.reason);
    if (error) return { success: false, error };
    const safetyGate = SAFETY_GATED_STAGES.has(parsed.data.status);
    await prisma.researchMission.update({ where: { id: current.id }, data: { status: parsed.data.status, closureReason: parsed.data.reason ?? null, riskReviewedAt: safetyGate ? new Date() : undefined } });
    revalidateTag(initiativeTag(access.initiativeId), 'default');
    revalidatePath(`/research/manage/${current.id}`);
    return { success: true, data: undefined };
  });
}

/**
 * Re-issues a closed or lapsed invitation, otherwise creates one. Null means the person is an
 * active member or holds a live invitation. A lapsed invite usually still reads INVITED,
 * because EXPIRED is only written when the invitee responds.
 */
async function openResearchInvitation(
  pair: { missionId: string; userId: string },
  invite: { invitedById: string; roleType: z.output<typeof inviteResearchMemberSchema>['roleType'] },
): Promise<{ id: string } | null> {
  const now = new Date();
  const fields = { ...invite, expiresAt: new Date(now.getTime() + INVITATION_TTL_MS) };
  const [reissued] = await prisma.researchMembership.updateManyAndReturn({
    where: { ...pair, OR: [{ status: { in: ['DECLINED', 'LEFT', 'REVOKED', 'EXPIRED'] } }, { status: 'INVITED', expiresAt: { lte: now } }] },
    data: { ...fields, status: 'INVITED', invitedAt: now, respondedAt: null, validFrom: null, validUntil: null, revokedAt: null },
    select: { id: true },
  });
  if (reissued) return reissued;
  try {
    return await prisma.researchMembership.create({ data: { ...pair, ...fields }, select: { id: true } });
  } catch (error: unknown) {
    if (isPrismaUniqueConstraintError(error)) return null;
    throw error;
  }
}

export async function inviteResearchMemberAction(input: unknown): Promise<ApiResponse<{ id: string }>> {
  return runAction('inviteResearchMemberAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = inviteResearchMemberSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const recipient = await prisma.user.findFirst({ where: { email: parsed.data.recipientEmail.toLowerCase(), deletedAt: null, isSuspended: false }, select: { id: true } });
    if (!recipient || recipient.id === auth.data.id) return { success: false, error: 'Use the email of another active account.' };
    const membership = await openResearchInvitation({ missionId: parsed.data.missionId, userId: recipient.id }, { invitedById: auth.data.id, roleType: parsed.data.roleType });
    if (!membership) return { success: false, error: await localizeActionMessage('research.memberNotInvitable') };
    await prisma.notification.create({ data: { userId: recipient.id, senderId: auth.data.id, type: 'SYSTEM', title: 'Joint action research invitation', message: 'You have been invited to join a research initiative.', link: `/research/invitations/${membership.id}` } });
    revalidatePath('/research');
    return { success: true, data: membership };
  });
}

export async function respondToResearchInvitationAction(membershipId: string, accept: boolean): Promise<ApiResponse<void>> {
  return runAction('respondToResearchInvitationAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const membership = await tx.researchMembership.findUnique({ where: { id: membershipId }, include: { mission: { select: { initiativeId: true } } } });
      if (!membership || membership.userId !== auth.data.id) return false;
      if (membership.status === 'ACTIVE' && accept) return true;
      if (membership.status !== 'INVITED') return false;
      if (membership.expiresAt && membership.expiresAt <= now) {
        await tx.researchMembership.update({ where: { id: membershipId }, data: { status: 'EXPIRED', respondedAt: now } });
        return false;
      }
      if (!accept) {
        await tx.researchMembership.update({ where: { id: membershipId }, data: { status: 'DECLINED', respondedAt: now } });
        return true;
      }
      await tx.researchMembership.update({ where: { id: membershipId }, data: { status: 'ACTIVE', respondedAt: now, validFrom: now } });
      await tx.initiativeRole.upsert({ where: { initiativeId_userId_roleType: { initiativeId: membership.mission.initiativeId, userId: auth.data.id, roleType: membership.roleType } }, create: { initiativeId: membership.mission.initiativeId, userId: auth.data.id, roleType: membership.roleType, contributionType: 'Joint action research member' }, update: { leftAt: null } });
      return true;
    });
    if (!result) return { success: false, error: 'Invitation is unavailable or expired' };
    revalidatePath('/research');
    return { success: true, data: undefined };
  });
}

export async function revokeResearchInvitationAction(membershipId: string): Promise<ApiResponse<void>> {
  return runAction('revokeResearchInvitationAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const membership = await prisma.researchMembership.findUnique({ where: { id: membershipId }, select: { missionId: true, status: true } });
    if (!membership || !(await ownerCanManage(membership.missionId, auth.data.id))) return { success: false, error: 'Unauthorized' };
    if (membership.status !== 'INVITED') return { success: false, error: 'Only pending invitations can be revoked.' };
    await prisma.researchMembership.update({ where: { id: membershipId }, data: { status: 'REVOKED', revokedAt: new Date() } });
    revalidatePath('/research');
    return { success: true, data: undefined };
  });
}

export async function createResearchFindingAction(input: unknown): Promise<ApiResponse<{ id: string }>> {
  return runAction('createResearchFindingAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = findingSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const finding = await prisma.researchFinding.create({ data: { ...parsed.data, authorId: auth.data.id }, select: { id: true } });
    revalidatePath('/research');
    return { success: true, data: finding };
  });
}

export async function createResearchLinkAction(input: unknown): Promise<ApiResponse<{ id: string }>> {
  return runAction('createResearchLinkAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = researchLinkSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    if (parsed.data.findingId) {
      const finding = await prisma.researchFinding.findFirst({ where: { id: parsed.data.findingId, missionId: parsed.data.missionId }, select: { id: true } });
      if (!finding) return { success: false, error: 'Finding not found for this research mission.' };
    }
    const link = await prisma.researchLink.create({ data: { ...parsed.data, createdById: auth.data.id }, select: { id: true } });
    revalidatePath(`/research/manage/${parsed.data.missionId}`);
    return { success: true, data: link };
  });
}

export async function publishResearchMissionAction(missionId: string, publish: boolean, slug?: string): Promise<ApiResponse<void>> {
  return runAction('publishResearchMissionAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const access = await ownerCanManage(missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const mission = await prisma.researchMission.findUnique({ where: { id: missionId }, select: { id: true, publicSlug: true, question: true, status: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true } });
    if (!mission) return { success: false, error: 'Not found' };
    const publication = prepareMissionPublication(mission, publish, slug);
    if ('error' in publication) return { success: false, error: publication.error };
    await prisma.researchMission.update({ where: { id: missionId }, data: publication });
    if (mission.publicSlug) revalidatePath(`/research/${mission.publicSlug}`);
    if (publication.publicSlug) revalidatePath(`/research/${publication.publicSlug}`);
    return { success: true, data: undefined };
  });
}

export async function publishInitiativeUpdateAction(updateId: string, publish: boolean): Promise<ApiResponse<void>> {
  return runAction('publishInitiativeUpdateAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const update = await prisma.initiativeUpdate.findUnique({
      where: { id: updateId },
      select: {
        authorId: true,
        publicConsentAt: true,
        allowPublicAttribution: true,
        initiativeId: true,
        initiative: {
          select: {
            researchMission: {
              select: { id: true, publicSlug: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true, status: true },
            },
          },
        },
      },
    });
    if (!update?.initiative.researchMission) return { success: false, error: 'Not found' };
    const access = await ownerCanManage(update.initiative.researchMission.id, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const error = updatePublicationError(update.initiative.researchMission, publish, Boolean(update.publicConsentAt));
    if (error) return { success: false, error };
    await prisma.initiativeUpdate.update({ where: { id: updateId }, data: { publishedAt: publish ? new Date() : null, allowPublicAttribution: publish && update.allowPublicAttribution } });
    if (update.initiative.researchMission.publicSlug) revalidatePath(`/research/${update.initiative.researchMission.publicSlug}`);
    return { success: true, data: undefined };
  });
}

export async function setResearchUpdatePublicConsentAction(updateId: string, allowPublicAttribution: boolean): Promise<ApiResponse<void>> {
  return runAction('setResearchUpdatePublicConsentAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const update = await prisma.initiativeUpdate.findUnique({ where: { id: updateId }, select: { authorId: true, initiative: { select: { researchMission: { select: { id: true, publicSlug: true } } } } } });
    if (!update?.initiative.researchMission || update.authorId !== auth.data.id) return { success: false, error: 'Only the update author can set publication consent.' };
    // Fresh consent never republishes by itself (AUDIT-20261103-002): a publish that raced a
    // withdrawal is cleared, so republication needs a new coordinator publish after consent.
    await prisma.initiativeUpdate.update({ where: { id: updateId }, data: { publicConsentAt: new Date(), allowPublicAttribution, publishedAt: null } });
    const slug = update.initiative.researchMission.publicSlug;
    if (slug) revalidatePath(`/research/${slug}`);
    return { success: true, data: undefined };
  });
}

export async function withdrawResearchUpdatePublicConsentAction(updateId: string): Promise<ApiResponse<void>> {
  return runAction('withdrawResearchUpdatePublicConsentAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const update = await prisma.initiativeUpdate.findUnique({ where: { id: updateId }, select: { authorId: true, initiative: { select: { researchMission: { select: { publicSlug: true } } } } } });
    const mission = update?.initiative.researchMission;
    if (!update || !mission || update.authorId !== auth.data.id) return { success: false, error: 'Only the update author can withdraw publication consent.' };
    await prisma.initiativeUpdate.update({ where: { id: updateId }, data: { publicConsentAt: null, publishedAt: null, allowPublicAttribution: false } });
    if (mission.publicSlug) revalidatePath(`/research/${mission.publicSlug}`);
    return { success: true, data: undefined };
  });
}

export async function addResearchProgressAction(missionId: string, narrative: string): Promise<ApiResponse<{ id: string }>> {
  return runAction('addResearchProgressAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const text = narrative.trim();
    if (text.length < 10 || text.length > 2000) return { success: false, error: 'Progress comments must be 10–2000 characters.' };
    const membership = await prisma.researchMembership.findFirst({ where: { missionId, userId: auth.data.id, status: 'ACTIVE' }, select: { mission: { select: { initiativeId: true } } } });
    const access = await ownerCanManage(missionId, auth.data.id);
    const initiativeId = access?.initiativeId ?? membership?.mission.initiativeId;
    if (!initiativeId) return { success: false, error: 'Join this research initiative before posting progress.' };
    const update = await prisma.initiativeUpdate.create({ data: { initiativeId, authorId: auth.data.id, narrative: text }, select: { id: true } });
    revalidatePath('/research');
    return { success: true, data: update };
  });
}

export async function publishResearchFindingAction(findingId: string, publish: boolean): Promise<ApiResponse<void>> {
  return runAction('publishResearchFindingAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const finding = await prisma.researchFinding.findUnique({ where: { id: findingId }, select: { missionId: true, mission: { select: { publicSlug: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true, status: true } } } });
    if (!finding) return { success: false, error: 'Not found' };
    if (!(await ownerCanManage(finding.missionId, auth.data.id))) return { success: false, error: 'Unauthorized' };
    const mission = finding.mission;
    if (publish && (mission.status === 'CLOSED' || hasUnresolvedSafety(mission))) return { success: false, error: 'Complete safety checks and address risks before publishing.' };
    await prisma.researchFinding.update({ where: { id: findingId }, data: { status: publish ? 'PUBLISHED' : 'DRAFT', publishedAt: publish ? new Date() : null } });
    if (mission.publicSlug) revalidatePath(`/research/${mission.publicSlug}`);
    return { success: true, data: undefined };
  });
}

export async function publishResearchGenerativeAnswerAction(input: unknown): Promise<ApiResponse<void>> {
  return runAction('publishResearchGenerativeAnswerAction', async () => {
    const auth = await getCurrentUser();
    if (!auth.success) return { success: false, error: 'Unauthorized' };
    const parsed = generativeAnswerSchema.safeParse(input);
    if (!parsed.success) return { success: false, errors: flattenError(parsed.error).fieldErrors };
    const access = await ownerCanManage(parsed.data.missionId, auth.data.id);
    if (!access) return { success: false, error: 'Unauthorized' };
    const mission = await prisma.researchMission.findUnique({ where: { id: parsed.data.missionId }, select: { publicSlug: true, capabilityGained: true, whatShouldContinue: true, adaptationForOthers: true, consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true, status: true } });
    if (!mission) return { success: false, error: 'Not found' };
    const [answerField, publishedAtField] = GENERATIVE_FIELDS[parsed.data.answer];
    const error = generativePublicationError(mission, mission[answerField], parsed.data.publish);
    if (error) return { success: false, error };
    await prisma.researchMission.update({ where: { id: parsed.data.missionId }, data: { [publishedAtField]: parsed.data.publish ? new Date() : null } });
    if (mission.publicSlug) revalidatePath(`/research/${mission.publicSlug}`);
    return { success: true, data: undefined };
  });
}
