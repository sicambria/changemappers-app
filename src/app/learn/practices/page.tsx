import Link from 'next/link';
import enCards from '../../../../docs/data/en/practice-cards.json';
import esCards from '../../../../docs/data/es/practice-cards.json';
import huCards from '../../../../docs/data/hu/practice-cards.json';
import { PracticeCards } from '@/components/features/learn/PracticeCards';
import { getLocale } from '@/lib/get-locale';
import { getServerTranslation } from '@/lib/server-i18n';

const CARDS = { en: enCards.cards, es: esCards.cards, hu: huCards.cards };

export async function generateMetadata() {
  const { t } = await getServerTranslation('learning');
  return { title: `${t('practices.metaTitle')} | Changemappers`, description: t('practices.intro') };
}

export default async function PracticeCardsPage() {
  const lang = await getLocale();
  const { t } = await getServerTranslation('learning');
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <Link href="/learn" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">{t('practices.back')}</Link>
      <h1 className="mt-5 text-4xl font-semibold text-gray-950 dark:text-gray-50">{t('practices.title')}</h1>
      <p className="mt-3 text-lg text-gray-600 dark:text-gray-300">{t('practices.intro')}</p>
      <p className="mt-2 text-gray-700 dark:text-gray-300">{t('practices.path')}</p>
      <p role="note" className="mt-4 rounded-r-lg border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-gray-800 dark:bg-emerald-950 dark:text-gray-100">{t('practices.support')}</p>
      <PracticeCards cards={CARDS[lang]} />
    </main>
  );
}
