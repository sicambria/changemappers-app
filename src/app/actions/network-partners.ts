'use server';

// Phase-3 Partners lazy island — read-only server action behind the Partners tab.
// The network-detail page no longer awaits `computeNetworkPartnersView` on every load;
// `NetworkPartnersIsland` calls this action on mount (i.e. only when the user opens the
// tab — inactive tab content unmounts, see `NetworkDetailTabs`). The compute itself only
// surfaces PUBLIC/APPROVED candidate networks plus aggregate self tallies, and the page
// already renders that view for any non-deleted network id, so the existence check below
// preserves the page's access parity (no new exposure). Unauthenticated + arbitrary id,
// so the aggregation is IP-rate-limited (feedback.ts precedent) — it must never become a
// remotely triggerable unbounded cross-join.
import { headers } from 'next/headers';
import { z } from 'zod';
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage, localizeActionZodError } from '@/lib/action-result-i18n';
import { getCurrentUser } from '@/app/actions/auth';
import { findViewableNetwork } from '@/lib/network-access';
import { computeNetworkPartnersView, type NetworkPartnersView } from '@/lib/network-partners';
import { rateLimitAsync } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import type { ApiResponse } from '@/types/common';

const networkIdSchema = z.string().min(1, 'common.invalidData');

/** Per-IP budget for the partners aggregation (up to 300 candidate networks + group-bys). */
const PARTNERS_RATE_LIMIT = 30;
const PARTNERS_RATE_WINDOW_MS = 60 * 1000;

export async function getNetworkPartnersViewAction(networkId: string): Promise<ApiResponse<NetworkPartnersView>> {
  try {
    const headerList = await headers();
    const ip = getClientIp(headerList);
    const rl = await rateLimitAsync(`network_partners_${ip}`, PARTNERS_RATE_LIMIT, PARTNERS_RATE_WINDOW_MS);
    if (!rl.success) {
      return { success: false, error: await localizeActionMessage('network.partners.tooManyRequests') };
    }

    const validated = networkIdSchema.parse(networkId);
    // Same read-authorization as the detail page (visibility + moderation) — AUDIT-20261103-016.
    const userRes = await getCurrentUser();
    const user = userRes.success ? userRes.data?.user : undefined;
    const actor = user ? { id: user.id, isAdmin: user.isAdmin ?? false } : null;
    const network = await findViewableNetwork(validated, actor);
    if (!network) {
      return { success: false, error: await localizeActionMessage('network.notFound') };
    }
    const view = await computeNetworkPartnersView(network.id, network.name);
    return { success: true, data: view };
  } catch (e) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('getNetworkPartnersViewAction error', e);
    return { success: false, error: await localizeActionMessage('network.partners.loadFailed') };
  }
}
