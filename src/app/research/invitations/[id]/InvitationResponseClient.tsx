'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { respondToResearchInvitationAction } from '@/app/actions/research';

export default function InvitationResponseClient({ membershipId, question, expired }: Readonly<{ membershipId: string; question: string; expired: boolean }>) {
  const { t } = useTranslation('research');
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function respond(accept: boolean) {
    setBusy(true);
    const result = await respondToResearchInvitationAction(membershipId, accept);
    setBusy(false);
    if (!result.success) {
      setMessage(result.error ?? t('invitationUnavailable'));
      return;
    }
    router.push('/research');
    router.refresh();
  }

  return <main className="mx-auto max-w-xl space-y-5 px-4 py-10 text-slate-100">
    <h1 className="text-3xl font-bold">{t('invitationTitle')}</h1>
    <p className="text-slate-300">{t('invitationPrompt', { question })}</p>
    {expired ? <p role="alert" className="rounded bg-slate-900 p-3">{t('invitationExpired')}</p> : <div className="flex gap-3"><button disabled={busy} className="rounded bg-sky-700 px-4 py-2" onClick={() => respond(true)}>{t('acceptInvitation')}</button><button disabled={busy} className="rounded border border-slate-600 px-4 py-2" onClick={() => respond(false)}>{t('declineInvitation')}</button></div>}
    {message && <p role="alert" className="rounded bg-slate-900 p-3">{message}</p>}
  </main>;
}
