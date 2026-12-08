import Link from 'next/link';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { notFound } from 'next/navigation';
import ConnectingGuideClient from '@/components/features/learn/ConnectingGuideClient';
import { getLocale } from '@/lib/get-locale';
import { getServerTranslation } from '@/lib/server-i18n';
import { logger } from '@/lib/logger';
import { parseConnectionGuide, type ConnectingGuide } from '@/lib/connection-guide';

export async function generateMetadata() {
  const { t } = await getServerTranslation('learning');
  return { title: `${t('connecting.metaTitle')} | Changemappers`, description: t('connecting.metaDescription') };
}

async function tryLoadCandidate(candidate: string): Promise<ConnectingGuide | null> {
  let raw: string;
  try {
    raw = await fs.readFile(path.join(process.cwd(), 'docs', 'data', candidate, 'connection-guide.json'), 'utf-8');
  } catch (e) {
    logger.warn({ candidate, err: e }, 'failed to load connection guide JSON');
    return null;
  }
  const parsed = parseConnectionGuide(raw);
  if (!parsed) {
    logger.warn({ candidate }, 'connection guide JSON failed shape validation');
    return null;
  }
  return parsed;
}

async function loadGuide(lang: string): Promise<{ guide: ConnectingGuide; usedFallback: boolean } | null> {
  const candidates = lang === 'en' ? ['en'] : [lang, 'en'];
  for (const [index, candidate] of candidates.entries()) {
    const guide = await tryLoadCandidate(candidate);
    if (guide) return { guide, usedFallback: index > 0 };
  }
  return null;
}

export default async function ConnectingGuidePage() {
  const lang = await getLocale();
  const { t } = await getServerTranslation('learning');
  const loaded = await loadGuide(lang);
  if (!loaded) notFound();
  const { guide, usedFallback } = loaded;

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <Link href="/learn" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">{t('connecting.back')}</Link>
      <h1 className="mt-5 text-4xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.title')}</h1>
      <p className="mt-3 text-lg text-gray-600 dark:text-gray-300">{t('connecting.intro')}</p>
      <p role="note" className="mt-4 rounded-r-lg border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-gray-800 dark:bg-emerald-950 dark:text-gray-100">{t('connecting.support')}</p>
      <ConnectingGuideClient guide={guide} usedFallback={usedFallback} />
    </main>
  );
}
