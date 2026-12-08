import Link from 'next/link';
import { getCurrentUser } from '@/lib/get-current-user';
import { scanInitiativesAction } from '@/app/actions/board-scan';
import BoardScanClient from '@/components/features/coordinate/BoardScanClient';
import ClientRedirect from '@/components/shared/ClientRedirect';
import { getServerTranslation } from '@/lib/server-i18n';

export const dynamic = 'force-dynamic';

export default async function BoardScanPage() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) {
    return <ClientRedirect href="/login?redirect=/tasks/scan" />;
  }

  const { t } = await getServerTranslation('coordinate');

  const result = await scanInitiativesAction({});
  const initialData = result.success && result.data
    ? result.data
    : { groups: [], total: 0 };

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="max-w-screen-lg mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{t('scan.title')}</h1>
            <p className="text-sm text-gray-500 mt-1">{t('scan.subtitle')}</p>
          </div>
          <Link
            href="/tasks/personal"
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition shadow-sm"
          >
            {t('nav.myBoard')}
          </Link>
        </div>
        <BoardScanClient initialResult={initialData} />
      </div>
    </main>
  );
}
