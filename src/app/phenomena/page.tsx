import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/get-current-user';
import { getServerTranslation } from '@/lib/server-i18n';
import { isPhenomenaSliceAEnabled } from '@/lib/phenomena/slice-a/contracts';
import { isPhenomenaSliceBEnabled } from '@/lib/phenomena/slice-b/contracts';
import PhenomenaPilotClient from './PhenomenaPilotClient';

export const dynamic = 'force-dynamic';

export default async function PhenomenaPage() {
  const { t } = await getServerTranslation('phenomena');
  const auth = await getCurrentUser();
  if (!auth.success) redirect('/login');
  if (!isPhenomenaSliceAEnabled()) return <main className="mx-auto max-w-3xl p-8"><h1 className="text-3xl font-semibold">{t('title')}</h1><p className="mt-3">{t('disabled')}</p></main>;
  return <PhenomenaPilotClient canSteward={Boolean(auth.data.isAdmin)} sliceBEnabled={isPhenomenaSliceBEnabled()} />;
}
