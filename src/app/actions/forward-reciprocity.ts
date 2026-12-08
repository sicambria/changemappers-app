'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import { getCurrentUser } from '@/lib/get-current-user';
import type { ApiResponse } from '@/types/modalities';

export type ForwardReciprocityTrigger = 'ACCEPTED_MATCH' | 'USED_TEMPLATE' | 'SAVED_PATTERN' | 'BROWSED_CASE';

export async function ensureForwardReciprocityPrompt(input: {
  trigger: ForwardReciprocityTrigger;
  triggerEntityId?: string;
}): Promise<ApiResponse<{ id: string }>> {
  // Derive the owner from the authenticated session — never a caller-supplied
  // `userId`. As a `'use server'` export this is directly client-invocable, so a
  // caller-controlled `userId` was a write-IDOR (an attacker could plant a
  // reciprocity prompt onto any user's account).
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };
  const userId = auth.data.id;

  const prompt = await prisma.forwardReciprocityPrompt.upsert({
    where: { userId_trigger_triggerEntityId: { userId, trigger: input.trigger, triggerEntityId: input.triggerEntityId ?? '' } },
    update: {},
    create: { userId, trigger: input.trigger, triggerEntityId: input.triggerEntityId ?? '' },
    select: { id: true },
  });
  return { success: true, data: prompt };
}

type RespondInput = {
  promptId: string;
  responseText?: string;
  createdOfferId?: string;
  skip?: boolean;
};

/**
 * One answer closes the whole pending backlog, so the next card does not appear
 * immediately. No score, counter, or ledger is derived from this.
 */
async function closeBacklog(userId: string, input: RespondInput): Promise<{ id: string } | null> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    // Serialize every response/backlog transition for this user before any
    // prompt row is written. Locking individual prompts can deadlock when two
    // responses each try to dismiss the other's prompt.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const claimed = await tx.forwardReciprocityPrompt.updateMany({
      where: { id: input.promptId, userId, completedAt: null, skippedAt: null },
      data: input.skip ? { skippedAt: now } : { responseText: input.responseText?.trim() || null, createdOfferId: input.createdOfferId || null, completedAt: now },
    });
    if (claimed.count !== 1) return null;

    await tx.forwardReciprocityPrompt.updateMany({
      where: { userId, completedAt: null, skippedAt: null, id: { not: input.promptId } },
      data: { skippedAt: now },
    });
    return { id: input.promptId };
  });
}

export async function respondToForwardReciprocityPromptAction(input: RespondInput): Promise<ApiResponse<{ id: string }>> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  try {
    const prompt = await prisma.forwardReciprocityPrompt.findUnique({
      where: { id: input.promptId },
      select: { id: true, userId: true, completedAt: true, skippedAt: true },
    });
    if (!prompt || prompt.userId !== auth.data.id) return { success: false, error: 'Prompt not found' };
    // A stale tab or replayed submit must not re-stamp the row or silently
    // close prompts created after the first answer.
    if (prompt.completedAt || prompt.skippedAt) return { success: true, data: { id: prompt.id } };

    const updated = await closeBacklog(auth.data.id, input);
    revalidatePath('/dashboard');
    return { success: true, data: updated ?? { id: prompt.id } };
  } catch (error) {
    logActionError('respondToForwardReciprocityPromptAction', error, { promptId: input.promptId });
    return { success: false, error: await localizeActionMessage('common.operationFailed') };
  }
}
