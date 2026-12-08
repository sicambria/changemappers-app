'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';

type Mission = { id?: string; publicSlug?: string | null; question: string; status: string; publishedAt?: Date | null };

export default function ResearchIndexClient({ owned, publicMissions }: Readonly<{ owned: Mission[]; publicMissions: Mission[] }>) {
  const { t } = useTranslation('research');
  return <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 text-slate-100">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-bold">{t('title')}</h1><p className="mt-2 text-slate-300">{t('intro')}</p></div><Link className="rounded-lg bg-sky-600 px-4 py-2 font-semibold" href="/research/new">{t('start')}</Link></header>
    {owned.length > 0 && <section><h2 className="mb-3 text-xl font-semibold">{t('yourInitiatives')}</h2><div className="grid gap-3 md:grid-cols-2">{owned.map((mission) => <Link key={mission.id} href={`/research/manage/${mission.id}`} className="rounded-xl border border-slate-700 p-4 hover:border-sky-500"><h3 className="font-semibold">{mission.question}</h3><p className="mt-2 text-sm text-slate-300">{mission.status}{mission.publishedAt ? ` · ${t('published')}` : ` · ${t('private')}`}</p></Link>)}</div></section>}
    <section><h2 className="mb-3 text-xl font-semibold">{t('publicTrackers')}</h2>{publicMissions.length ? <div className="grid gap-3 md:grid-cols-2">{publicMissions.map((mission) => mission.publicSlug && <Link key={mission.publicSlug} href={`/research/${mission.publicSlug}`} className="rounded-xl border border-slate-700 p-4 hover:border-sky-500"><h3 className="font-semibold">{mission.question}</h3><p className="mt-2 text-xs uppercase tracking-wide text-sky-300">{mission.status}</p></Link>)}</div> : <p className="text-slate-400">{t('noPublic')}</p>}</section>
  </main>;
}
