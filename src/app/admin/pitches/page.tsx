import { adminListPitchesAction } from '@/app/actions/admin/content-management';
import { PitchesAdminClient } from './PitchesAdminClient';

export default async function AdminPitchesPage() {
  const result = await adminListPitchesAction();
  const initial = result.success && result.data
    ? result.data.map((p) => ({
        id: p.id,
        name: p.name,
        summary: p.summary,
        status: p.status,
        ownerName: p.User?.displayName ?? p.User?.name ?? p.authorId,
      }))
    : [];

  return <PitchesAdminClient initial={initial} />;
}
