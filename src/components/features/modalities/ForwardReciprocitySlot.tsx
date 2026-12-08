/**
 * Server component: shows the pending pass-it-forward card, or nothing. A
 * failed or hung read must never take the dashboard down with it.
 */

import { logActionError } from '@/lib/action-logger';
import { findPendingForwardReciprocityPrompt } from '@/lib/forward-reciprocity';
import ForwardReciprocityPrompt from './ForwardReciprocityPrompt';

export const SLOT_TIMEOUT_MS = 3000;

async function readPendingPrompt(userId: string): Promise<{ id: string } | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('forward reciprocity read timed out')), SLOT_TIMEOUT_MS);
  });
  try {
    return await Promise.race([findPendingForwardReciprocityPrompt(userId), timeout]);
  } catch (error) {
    logActionError('forwardReciprocitySlot', error, { userId });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function ForwardReciprocitySlot({ userId }: Readonly<{ userId: string }>) {
  const pending = await readPendingPrompt(userId);
  return pending ? <ForwardReciprocityPrompt key={pending.id} promptId={pending.id} /> : null;
}
