'use server';

/**
 * Admin "wipe demo data" — a destructive, env-gated, step-up-guarded reset of DEMO
 * content only (NOT a prod-wide truncate).
 *
 * Defence-in-depth, in this exact order:
 *   1. Environment gate — refuses unless `NODE_ENV !== 'production'` AND `ALLOW_DEMO_WIPE === '1'`.
 *      Evaluated FIRST so production hard-refuses even for an admin who holds a valid grant.
 *   2. Admin check — the caller must be an authenticated admin.
 *   3. Step-up gate — a fresh `STEP_UP_PURPOSES.WIPE_DB` grant bound to the admin user.
 *
 * The reset is strictly demo-scoped: it composes the existing demo-seed machinery
 * (`clearDemoData` + `deleteBatchDemoUsers`) and reseeds via `seedNetworkData`. Every delete
 * is keyed on the `[DEMO] ` title prefix or the `@demo.changemappers.local` email suffix, so
 * no real-user / non-demo row is ever touched. It never truncates real content — there is no
 * full-database wipe action; a real-data reset is deliberately not an available capability.
 */

import { localizeActionMessage } from '@/lib/action-result-i18n';
import { logActionError } from '@/lib/action-logger';
import { getCurrentUser } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { requireStepUp } from '@/lib/step-up-guard';
import {
  STEP_UP_PURPOSES,
  stepUpRequiredResponse,
  type StepUpRequiredResponse,
} from '@/lib/step-up';
import { clearDemoData, deleteBatchDemoUsers, seedNetworkData } from '@/app/actions/admin/seed';
import { isDemoWipeAllowed } from '@/lib/demo-wipe-policy';
import { revalidatePath } from 'next/cache';

export type WipeDemoDataResult =
  | { success: true; message: string }
  | { success: false; error: string }
  | StepUpRequiredResponse;

/**
 * Reset DEMO data (clear `[DEMO]` content + demo users, then reseed the network) and
 * audit-log the operation. Returns a step-up challenge when no valid grant is held.
 */
export async function wipeDemoDataAction(): Promise<WipeDemoDataResult> {
  try {
    // 1. Environment gate — FIRST, so production refuses even with a valid grant.
    if (!isDemoWipeAllowed()) {
      return { success: false, error: await localizeActionMessage('admin.demoDataReset.notAllowed') };
    }

    // 2. Admin check.
    const auth = await getCurrentUser();
    if (!auth.success || !auth.data.isAdmin) {
      return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    // 3. Step-up gate — fresh, purpose-scoped, user-bound grant.
    const gate = await requireStepUp(STEP_UP_PURPOSES.WIPE_DB, auth.data.id);
    if (!gate.ok) {
      return stepUpRequiredResponse(
        STEP_UP_PURPOSES.WIPE_DB,
        await localizeActionMessage('admin.demoDataReset.stepUpRequired'),
      );
    }

    // Demo-scoped clear (no real-data path) ...
    const clearResult = await clearDemoData();
    if (!clearResult.success) {
      return { success: false, error: clearResult.error ?? await localizeActionMessage('common.deleteFailed') };
    }
    await deleteBatchDemoUsers();

    // ... then reseed the network.
    const seedResult = await seedNetworkData();
    if (!seedResult.success) {
      return { success: false, error: seedResult.error ?? await localizeActionMessage('admin.demoDataReset.failed') };
    }

    await createAuditLog({
      userId: auth.data.id,
      userEmail: auth.data.email,
      action: 'DATA_IMPORT',
      entityType: 'Demo',
      entityId: auth.data.id,
      metadata: { operation: 'wipe-demo-data' },
    });

    revalidatePath('/admin/data-reset');
    return { success: true, message: await localizeActionMessage('admin.demoDataReset.success') };
  } catch (error) {
    logActionError('Wipe Demo Data error', error);
    return { success: false, error: await localizeActionMessage('admin.demoDataReset.failed') };
  }
}
