import { adminListInitiativesAction } from '@/app/actions/admin/content-management';
import { InitiativesAdminClient } from './InitiativesAdminClient';

export default async function AdminInitiativesPage() {
  const result = await adminListInitiativesAction();
  const initial = result.success && result.data
    ? result.data.map((i) => ({
        id: i.id,
        title: i.title,
        description: i.description,
        state: i.state,
        ownerName: i.createdBy?.name ?? i.createdById,
      }))
    : [];

  return <InitiativesAdminClient initial={initial} />;
}
