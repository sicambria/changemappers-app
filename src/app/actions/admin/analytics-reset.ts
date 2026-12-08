'use server';

/**
 * Admin "analytics reset" — purges accumulated page-visit analytics, gated behind a fresh
 * step-up ("sudo mode") grant. Destructive + irreversible, so it requires BOTH an admin
 * session AND a recent purpose-scoped step-up re-authentication (see `@/lib/step-up`).
 *
 * Purge order: the raw `PageVisitLog` rows plus the three rollups
 * (`PageVisitDaily`/`Weekly`/`Monthly`) in a single transaction so analytics are wiped
 * atomically (no half-purged state). Audit-logged with the deleted counts.
 */
import prisma from '@/lib/prisma';
import type { ApiResponse } from '@/types/common';
import { getCurrentUser } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { logActionError } from '@/lib/action-logger';
import { requireStepUp } from '@/lib/step-up-guard';
import {
  STEP_UP_PURPOSES,
  stepUpRequiredResponse,
  type StepUpRequiredResponse,
} from '@/lib/step-up';

export type AnalyticsResetResult = { log: number; daily: number; weekly: number; monthly: number };

/**
 * Purge all accumulated page-visit analytics. Admin-only AND step-up-gated.
 */
export async function resetAnalyticsAction(): Promise<
  ApiResponse<AnalyticsResetResult> | StepUpRequiredResponse
> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false, error: 'common:errors.unauthorized' };
  }

  const gate = await requireStepUp(STEP_UP_PURPOSES.ANALYTICS_RESET, auth.data.id);
  if (!gate.ok) {
    return stepUpRequiredResponse(
      STEP_UP_PURPOSES.ANALYTICS_RESET,
      'admin:analyticsReset.stepUpRequired',
    );
  }

  try {
    const [log, daily, weekly, monthly] = await prisma.$transaction([
      prisma.pageVisitLog.deleteMany({}),
      prisma.pageVisitDaily.deleteMany({}),
      prisma.pageVisitWeekly.deleteMany({}),
      prisma.pageVisitMonthly.deleteMany({}),
    ]);

    const deleted: AnalyticsResetResult = {
      log: log.count,
      daily: daily.count,
      weekly: weekly.count,
      monthly: monthly.count,
    };

    await createAuditLog({
      userId: auth.data.id,
      userEmail: auth.data.email,
      action: 'DELETE',
      entityType: 'PageVisitAnalytics',
      entityId: auth.data.id,
      metadata: { deleted },
    });

    return { success: true, data: deleted };
  } catch (error) {
    logActionError('[admin/analytics-reset] Purge failed', error);
    return { success: false, error: 'common:errors.deleteFailed' };
  }
}
