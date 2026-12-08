import { adminListCampaignsAction } from '@/app/actions/admin/campaigns';
import { CampaignsAdminClient } from './CampaignsAdminClient';

export default async function CampaignsAdminPage() {
  const result = await adminListCampaignsAction();
  const campaigns = result.success ? result.data : [];

  return <CampaignsAdminClient initialCampaigns={campaigns} />;
}
