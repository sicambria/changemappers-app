import { NetworkPartnersPanel } from '@/components/features/networks/NetworkPartnersPanel';
import { computeNetworkPartnersView } from '@/lib/network-partners';

export async function NetworkPartnersIsland({ networkId, networkName }: Readonly<{ networkId: string; networkName: string }>) {
  const view = await computeNetworkPartnersView(networkId, networkName);
  return <NetworkPartnersPanel view={view} />;
}
