import { localizeActionMessage } from '@/lib/action-result-i18n';

/**
 * Refusal for a lifecycle transition whose conditional write matched no row: the
 * engagement is no longer in an allowed source state (replayed, stale or direct call).
 */
export async function refuseEngagementTransition(): Promise<{ success: false; error: string }> {
  return { success: false, error: await localizeActionMessage('engagement.invalidState') };
}
