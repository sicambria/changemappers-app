import { adminListMentoringRequestsAction } from '@/app/actions/admin/content-management';
import { MentoringAdminClient } from './MentoringAdminClient';

export default async function AdminMentoringPage() {
  const result = await adminListMentoringRequestsAction();
  const initial = result.success && result.data
    ? result.data.map((m) => ({
        id: m.id,
        domain: m.domain,
        guidanceSought: m.guidanceSought,
        isWithdrawn: m.isWithdrawn,
        ownerName: m.requester?.name ?? m.requesterId,
      }))
    : [];

  return <MentoringAdminClient initial={initial} />;
}
