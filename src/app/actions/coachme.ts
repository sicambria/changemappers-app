'use server';

import { revalidatePath } from 'next/cache';
import { DAY_MS } from '@/lib/constants';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import { verifyPassword } from '@/lib/auth';
import { rateLimitAsync } from '@/lib/rate-limit';
import { hasCrisisSignal } from '@/lib/coachme-crisis';
import type { CoachMeFocusTag, CoachMeEncryptionModel } from '@/lib/prisma';

export type { CoachMeFocusTag, CoachMeEncryptionModel } from '@/lib/prisma';

const SESSION_SELECT = {
  id: true, userId: true, focusTag: true, customFocusTag: true,
  whyImportant: true, sessionGoal: true, sessionSuccessCriteria: true,
  miracleSignsA: true, miracleSignsB: true, miracleSignsC: true, miracleOptional: true,
  scalingCurrent: true, scalingAlreadyHere: true, scalingResources: true,
  scalingRecentMoments: true, scalingNextStep: true,
  actionPlanV1: true, actionPlanFinal: true, actionOptional: true,
  sessionUsefulness: true, finalReflections: true,
  currentPhase: true, createdAt: true, updatedAt: true, completedAt: true, archivedAt: true,
} as const;

const SUPPORT_RESOURCE_SELECT = {
  id: true, region: true, name: true, type: true, contact: true, description: true,
  order: true, active: true,
} as const;

const TEXT_MAX = 20_000; // ciphertext is base64 (~4/3 of plaintext) + IV/tag
const textField = () => z.string().max(TEXT_MAX);

const FocusTagValues = ['WORK_CAREER', 'RELATIONSHIPS', 'HEALTH', 'PERSONAL_GROWTH', 'LIFE_BALANCE', 'OTHER'] as const;
const FocusTagSchema = z.enum(FocusTagValues);

// Text fields accept arbitrary strings because they arrive as AES-GCM ciphertext (base64).
const CreateSessionSchema = z.object({
  focusTag: FocusTagSchema.optional(),
  customFocusTag: textField().optional(),
  whyImportant: textField().optional(),
  sessionGoal: textField().min(1),
  sessionSuccessCriteria: textField().optional(),
});

const UpdateSessionSchema = z.object({
  currentPhase: z.number().int().min(0).max(8).optional(),
  focusTag: FocusTagSchema.optional(),
  customFocusTag: textField().optional(),
  whyImportant: textField().optional(),
  sessionGoal: textField().optional(),
  sessionSuccessCriteria: textField().optional(),
  miracleSignsA: textField().optional(),
  miracleSignsB: textField().optional(),
  miracleSignsC: textField().optional(),
  miracleOptional: textField().optional(),
  scalingCurrent: z.number().int().min(1).max(10).optional(),
  scalingAlreadyHere: z.number().int().min(1).max(10).optional(),
  scalingResources: textField().optional(),
  scalingRecentMoments: textField().optional(),
  scalingNextStep: textField().optional(),
  actionPlanV1: textField().optional(),
  actionPlanFinal: textField().optional(),
  actionOptional: textField().optional(),
  sessionUsefulness: z.number().int().min(1).max(10).optional(),
  finalReflections: textField().optional(),
});

const SaveConsentSchema = z.object({});

const SaveEncryptionConfigSchema = z.object({
  encryptionModel: z.enum(['STRONG', 'RECOVERABLE']),
  encryptionSalt: z.string().min(1),
  encryptedDek: z.string().nullable(),
  // AUDIT-20260627-009: required only when ROTATING (overwriting an existing config).
  // First-time setup leaves it undefined; the action enforces it conditionally below.
  currentPassword: z.string().optional(),
});

export type SessionData = Awaited<ReturnType<typeof getSession>>;
export type ConsentData = Awaited<ReturnType<typeof getConsentStatus>>;

function hasCompleteEncryptionConfig(consent: {
  encryptionModel: CoachMeEncryptionModel | null;
  encryptionSalt: string | null;
} | null): boolean {
  return !!consent?.encryptionModel && !!consent.encryptionSalt;
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2025';
}

async function requireActiveCoachmeConsent(userId: string): Promise<boolean> {
  const consent = await prisma.coachMeConsent.findUnique({
    where: { userId },
    select: { encryptionModel: true, encryptionSalt: true },
  });

  return hasCompleteEncryptionConfig(consent);
}

export async function getConsentStatus() {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  const consent = await prisma.coachMeConsent.findUnique({
    where: { userId },
    select: { id: true, agreedAt: true, encryptionModel: true, encryptionSalt: true },
  });

  return { success: true, data: consent, hasConsent: hasCompleteEncryptionConfig(consent) };
}

export async function getEncryptionConfig() {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  const consent = await prisma.coachMeConsent.findUnique({
    where: { userId },
    select: { encryptionModel: true, encryptionSalt: true, encryptedDek: true },
  });

  if (!consent?.encryptionModel || !consent.encryptionSalt) {
    return { success: false, error: 'Encryption not configured' };
  }

  return {
    success: true,
    data: {
      encryptionModel: consent.encryptionModel,
      encryptionSalt: consent.encryptionSalt,
      encryptedDek: consent.encryptedDek,
    },
  };
}

export async function saveConsent(_data: Record<string, never> = {}) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;
  SaveConsentSchema.parse(_data);

  const consent = await prisma.coachMeConsent.upsert({
    where: { userId },
    create: { userId, agreedAt: new Date() },
    update: { agreedAt: new Date() },
  });

  revalidatePath('/coachme');
  return { success: true, data: consent };
}

const PASSWORD_ATTEMPTS = 5;
const PASSWORD_WINDOW_MS = 5 * 60_000;

// Both password checks below are guess oracles for a stolen session: share one per-user budget.
async function isPasswordCheckThrottled(userId: string): Promise<boolean> {
  const rl = await rateLimitAsync(`coachme_pw_${userId}`, PASSWORD_ATTEMPTS, PASSWORD_WINDOW_MS);
  return !rl.success;
}

// AUDIT-20260627-009: re-auth guard for rotating existing CoachMe encryption material.
// Returns an error message when the caller may not rotate, or null when cleared.
async function assertCanRotateEncryption(
  userId: string,
  currentPassword: string | undefined,
): Promise<string | null> {
  if (!currentPassword) {
    return 'Re-authentication required to rotate encryption keys';
  }
  if (await isPasswordCheckThrottled(userId)) {
    return 'Too many attempts. Please try again later.';
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user?.passwordHash) {
    return 'No password set. OAuth users must set a password first.';
  }
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    return 'Incorrect password';
  }
  return null;
}

export async function saveEncryptionConfig(data: {
  encryptionModel: CoachMeEncryptionModel;
  encryptionSalt: string;
  encryptedDek: string | null;
  currentPassword?: string;
}) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;
  const parsed = SaveEncryptionConfigSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: 'Invalid data', issues: parsed.error.issues };
  }

  // AUDIT-20260627-009: overwriting an existing wrapped DEK/salt irreversibly destroys access to
  // all encrypted CoachMe data. Treat a write over EXISTING encryption material as a key rotation
  // and refuse it unless the caller re-authenticates with the current account password (mirrors
  // verifyAccountPassword). First-time setup (no existing material) stays password-free.
  const existing = await prisma.coachMeConsent.findUnique({
    where: { userId },
    select: { encryptionSalt: true, encryptedDek: true },
  });
  const hasExistingConfig = !!existing && (!!existing.encryptionSalt || !!existing.encryptedDek);

  if (hasExistingConfig) {
    const reauthError = await assertCanRotateEncryption(userId, parsed.data.currentPassword);
    if (reauthError) {
      return { success: false, error: reauthError };
    }
  }

  await prisma.coachMeConsent.update({
    where: { userId },
    data: {
      encryptionModel: parsed.data.encryptionModel,
      encryptionSalt: parsed.data.encryptionSalt,
      encryptedDek: parsed.data.encryptedDek,
    },
  });

  return { success: true };
}

export async function verifyAccountPassword(password: string) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (await isPasswordCheckThrottled(userId)) {
    return { success: false, error: 'Too many attempts. Please try again later.' };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user?.passwordHash) {
    return { success: false, error: 'No password set. OAuth users must set a password first.' };
  }

  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    return { success: false, error: 'Incorrect password' };
  }

  return { success: true };
}

export async function createSession(data: {
  focusTag?: CoachMeFocusTag;
  customFocusTag?: string;
  whyImportant?: string;
  sessionGoal: string;
  sessionSuccessCriteria?: string;
}) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;
  const parsed = CreateSessionSchema.safeParse(data);

  if (!parsed.success) {
    return { success: false, error: 'Invalid data', issues: parsed.error.issues };
  }

  const consent = await prisma.coachMeConsent.findUnique({
    where: { userId },
    select: { encryptionModel: true, encryptionSalt: true },
  });

  if (!hasCompleteEncryptionConfig(consent)) {
    return { success: false, error: 'Encryption setup required' };
  }

  const inactiveThreshold = new Date(Date.now() - 30 * DAY_MS);
  const existingSession = await prisma.coachMeSession.findFirst({
    where: { userId, completedAt: null, archivedAt: null, updatedAt: { gte: inactiveThreshold } },
    orderBy: { updatedAt: 'desc' },
    select: SESSION_SELECT,
  });

  if (existingSession) {
    return { success: true, data: existingSession, resumed: true };
  }

  const session = await prisma.coachMeSession.create({
    data: {
      userId,
      focusTag: parsed.data.focusTag ?? 'OTHER',
      customFocusTag: parsed.data.customFocusTag,
      whyImportant: parsed.data.whyImportant,
      sessionGoal: parsed.data.sessionGoal,
      sessionSuccessCriteria: parsed.data.sessionSuccessCriteria,
      currentPhase: 2,
    },
    select: SESSION_SELECT,
  });

  revalidatePath('/coachme');
  return { success: true, data: session, resumed: false };
}

export async function getSession(sessionId: string) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  const session = await prisma.coachMeSession.findFirst({
    where: { id: sessionId, userId },
    select: SESSION_SELECT,
  });

  if (!session) {
    return { success: false, error: 'Session not found' };
  }

  return { success: true, data: session };
}

export async function updateSessionPhase(sessionId: string, data: Record<string, unknown>) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  const existingSession = await prisma.coachMeSession.findFirst({
    where: { id: sessionId, userId },
    select: { id: true },
  });

  if (!existingSession) {
    return { success: false, error: 'Session not found' };
  }

  const parsed = UpdateSessionSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: 'Invalid data', issues: parsed.error.issues };
  }

  // Primary crisis detection runs client-side on plaintext before encryption (the server normally
  // only sees ciphertext). This server check covers callers that still send plaintext.
  const rawGoal = data.sessionGoal;
  if (typeof rawGoal === 'string' && hasCrisisSignal(rawGoal)) {
    return {
      success: true,
      data: await prisma.coachMeSession.update({
        where: { id: sessionId },
        data: { ...parsed.data, updatedAt: new Date() },
        select: SESSION_SELECT,
      }),
      crisisDetected: true,
    };
  }

  const session = await prisma.coachMeSession.update({
    where: { id: sessionId },
    data: { ...parsed.data, updatedAt: new Date() },
    select: SESSION_SELECT,
  });

  return { success: true, data: session };
}

export async function getSessionHistory(focusTag?: CoachMeFocusTag) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  const sessions = await prisma.coachMeSession.findMany({
    where: {
      userId,
      completedAt: { not: null },
      ...(focusTag ? { focusTag } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true, createdAt: true, focusTag: true, customFocusTag: true,
      sessionUsefulness: true, actionPlanFinal: true, actionPlanV1: true,
    },
  });

  return { success: true, data: sessions };
}

export async function getActiveSession() {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  const inactiveThreshold = new Date(Date.now() - 30 * DAY_MS);

  const session = await prisma.coachMeSession.findFirst({
    where: { userId, completedAt: null, archivedAt: null, updatedAt: { gte: inactiveThreshold } },
    orderBy: { updatedAt: 'desc' },
    select: SESSION_SELECT,
  });

  return { success: true, data: session };
}

export async function completeSession(sessionId: string) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  try {
    const session = await prisma.coachMeSession.update({
      where: { id: sessionId, userId },
      data: { completedAt: new Date(), currentPhase: 8 },
      select: SESSION_SELECT,
    });

    revalidatePath('/coachme');
    revalidatePath('/coachme/progress');

    return { success: true, data: session };
  } catch (error) {
    if (isRecordNotFound(error)) return { success: false, error: 'Session not found' };
    throw error;
  }
}

export async function deleteSession(sessionId: string) {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  try {
    await prisma.coachMeSession.delete({ where: { id: sessionId, userId } });
  } catch (error) {
    if (isRecordNotFound(error)) return { success: false, error: 'Session not found' };
    throw error;
  }

  revalidatePath('/coachme');
  revalidatePath('/coachme/progress');

  return { success: true };
}

export async function exportSessionJSON(sessionId: string) {
  // Ciphertext limitation (review F3): this returns the server-held ciphertext
  // (base64) for RECOVERABLE/STRONG rows — clients should prefer the client-side
  // export built from the decrypted session. Kept for history/back-compat.
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    return { success: false, error: 'Not authenticated' };
  }

  const userId = userRes.data.user.id;

  if (!await requireActiveCoachmeConsent(userId)) {
    return { success: false, error: 'CoachMe consent required' };
  }

  const session = await prisma.coachMeSession.findFirst({
    where: { id: sessionId, userId },
    select: SESSION_SELECT,
  });

  if (!session) {
    return { success: false, error: 'Session not found' };
  }

  const exportData = {
    session_date: session.createdAt.toISOString().split('T')[0],
    topic: session.customFocusTag || session.focusTag,
    why_important: session.whyImportant,
    session_goal: session.sessionGoal,
    session_success_criteria: session.sessionSuccessCriteria,
    success_criteria: {
      a: session.miracleSignsA,
      b: session.miracleSignsB,
      c: session.miracleSignsC,
      optional: session.miracleOptional,
    },
    scaling: {
      current: session.scalingCurrent,
      already_here_score: session.scalingAlreadyHere,
      resources: session.scalingResources,
      recent_moments: session.scalingRecentMoments,
      next_step: session.scalingNextStep,
    },
    action_plan: {
      initial: session.actionPlanV1,
      final: session.actionPlanFinal,
      notes: session.actionOptional,
    },
    closing: {
      session_usefulness: session.sessionUsefulness,
      final_reflections: session.finalReflections,
    },
  };

  return { success: true, data: exportData };
}

export async function getSupportResources(region: string = 'HU') {
  const resources = await prisma.coachMeSupportResource.findMany({
    where: { region, active: true },
    orderBy: { order: 'asc' },
    take: 50,
    select: SUPPORT_RESOURCE_SELECT,
  });

  return { success: true, data: resources };
}

export async function archiveInactiveSessions() {
  // Exported from a 'use server' module → a public RPC endpoint. This is a maintenance
  // sweep that bulk-archives EVERY user's inactive sessions, so it must be admin-only —
  // otherwise any caller can trigger a platform-wide bulk write.
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data?.user.isAdmin) {
    return { success: false, error: 'Unauthorized' as const };
  }

  const inactiveThreshold = new Date(Date.now() - 30 * DAY_MS);

  const result = await prisma.coachMeSession.updateMany({
    where: { completedAt: null, archivedAt: null, updatedAt: { lt: inactiveThreshold } },
    data: { archivedAt: new Date() },
  });

  return { success: true, archivedCount: result.count };
}
