import Link from 'next/link';
import { RepairGuide } from '@/components/features/governance/RepairGuide';
import { getServerTranslation } from '@/lib/server-i18n';

export async function generateMetadata() {
  const { t } = await getServerTranslation('common');
  return { title: `${t('repair.title')} | Changemappers`, description: t('repair.intro') };
}

export default async function RepairPage() {
  const { t } = await getServerTranslation('common');
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <Link href="/about/governance/charter" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">{t('repair.back')}</Link>
      <h1 className="mt-5 text-4xl font-semibold text-gray-950 dark:text-gray-50">{t('repair.title')}</h1>
      <p className="mt-3 text-lg text-gray-600 dark:text-gray-300">{t('repair.intro')}</p>
      <RepairGuide />
    </main>
  );
}
