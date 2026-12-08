import { isDemoWipeAllowed } from '@/lib/demo-wipe-policy';
import { DemoDataResetClient } from '@/components/features/admin/DemoDataResetClient';

// Admin-guarded by src/app/admin/layout.tsx. The env gate (NODE_ENV !== 'production'
// AND ALLOW_DEMO_WIPE === '1') is computed server-side and passed down so the client
// only enables the destructive control when the environment permits it. The action
// re-enforces the same gate, so this is purely a UX affordance, never the boundary.
export default async function DataResetAdminPage() {
  const allowed = isDemoWipeAllowed();
  return <DemoDataResetClient allowed={allowed} />;
}
