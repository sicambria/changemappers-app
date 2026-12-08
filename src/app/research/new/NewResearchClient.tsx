'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { createResearchMissionAction } from '@/app/actions/research';
import { ActionRequirements } from '@/components/ui/ActionRequirements';
import { useValidationErrors } from '@/hooks/useValidationErrors';

function optionalFormValue(form: FormData, name: string) {
  return form.get(name) || undefined;
}

function researchMissionInput(form: FormData) {
  return {
    initiativeId: form.get('initiativeId'),
    question: form.get('question'), whyItMatters: form.get('whyItMatters'),
    whoKnows: optionalFormValue(form, 'whoKnows'), whoIsAffected: optionalFormValue(form, 'whoIsAffected'),
    whoMayBeMissing: optionalFormValue(form, 'whoMayBeMissing'), askedBy: optionalFormValue(form, 'askedBy'),
    supportAndResources: optionalFormValue(form, 'supportAndResources'),
    decisionAuthority: optionalFormValue(form, 'decisionAuthority'),
    responseCommitment: optionalFormValue(form, 'responseCommitment'),
    consentConfirmed: form.has('consentConfirmed'), privacyRisk: form.has('privacyRisk'),
    harmRisk: form.has('harmRisk'), powerPressureRisk: form.has('powerPressureRisk'),
    riskResolution: optionalFormValue(form, 'riskResolution'),
  };
}

export default function NewResearchClient({ initiatives }: Readonly<{ initiatives: { id: string; title: string }[] }>) {
  const { t } = useTranslation('research');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { formError, setErrors, clearErrors } = useValidationErrors();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); clearErrors(); setBusy(true);
    const form = new FormData(event.currentTarget);
    const result = await createResearchMissionAction(researchMissionInput(form));
    setBusy(false);
    if (result.success) router.push(`/research/manage/${result.data.id}`);
    else setErrors({ ...result, error: result.error ?? t('createFailed') });
  }

  const input = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100';
  const field = (key: string, name: string, required = false) => <label className="block space-y-1" key={key}><span>{t(key)}{required ? ' *' : ''}</span><textarea className={input} name={name} rows={2} required={required} maxLength={2000} /></label>;
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-slate-100">
    <Link href="/research" className="text-sm text-sky-300">← {t('back')}</Link>
    <header><h1 className="text-3xl font-bold">{t('start')}</h1><p className="mt-2 text-slate-300">{t('intro')}</p></header>
    {initiatives.length === 0 && <output aria-labelledby="research-no-initiative-title" className="block space-y-3 rounded-xl border border-amber-700 bg-amber-950/40 p-5">
      <h2 id="research-no-initiative-title" className="font-semibold text-amber-100">{t('noInitiativeTitle')}</h2>
      <p className="text-sm text-amber-100/90">{t('noInitiativeDescription')}</p>
      <Link href="/kanban/initiative/new" className="inline-flex rounded-lg bg-amber-200 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-100">{t('createInitiative')}</Link>
    </output>}
    <form onSubmit={submit} className="space-y-5 rounded-xl border border-slate-700 bg-slate-950 p-6">
      <label className="block space-y-1"><span>{t('initiative')} *</span><select className={input} name="initiativeId" required defaultValue=""><option value="" disabled>{t('selectInitiative')}</option>{initiatives.map((initiative) => <option key={initiative.id} value={initiative.id}>{initiative.title}</option>)}</select></label>
      {field('question', 'question', true)}{field('why', 'whyItMatters', true)}
      <details><summary className="cursor-pointer font-semibold">{t('whoKnows')}</summary><div className="mt-4 space-y-4">{field('whoKnows', 'whoKnows')}{field('affected', 'whoIsAffected')}{field('missing', 'whoMayBeMissing')}{field('askedBy', 'askedBy')}{field('support', 'supportAndResources')}{field('authority', 'decisionAuthority')}{field('response', 'responseCommitment')}</div></details>
      <section className="space-y-3"><h2 className="font-semibold">{t('safety')}</h2>
        {[['consentConfirmed','consent'],['privacyRisk','privacy'],['harmRisk','harm'],['powerPressureRisk','power']].map(([name,key]) => <label key={name} className="flex gap-3"><input type="checkbox" name={name} defaultChecked={name === 'consentConfirmed'} /><span>{t(key)}</span></label>)}
        <label className="block space-y-1"><span>How will you address any risk found?</span><textarea className={input} name="riskResolution" rows={2} maxLength={2000} /></label>
      </section>
      {formError && <p role="alert" className="text-red-300">{formError}</p>}
      <ActionRequirements id="research-create-requirements" requirements={[initiatives.length === 0 ? t('selectInitiative') : null]} />
      <button aria-describedby="research-create-requirements" disabled={busy || initiatives.length === 0} className="rounded-lg bg-sky-600 px-4 py-2 font-semibold disabled:opacity-50">{busy ? '…' : t('create')}</button>
    </form>
  </main>;
}
