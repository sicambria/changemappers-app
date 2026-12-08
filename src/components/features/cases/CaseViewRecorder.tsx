'use client';

import { useEffect, useRef } from 'react';
import { ensureForwardReciprocityPrompt } from '@/app/actions/forward-reciprocity';

/**
 * CaseViewRecorder
 *
 * Records an explicit BROWSED_CASE forward-reciprocity prompt after a case
 * detail view renders. This keeps the write out of the server render path
 * (GET must stay read-only) while preserving the prompt-creation behaviour.
 *
 * Storm-guard safe by construction: ref-guarded single fire, a stable string
 * prop as the only dep, no `t` in deps, no setState — so it cannot
 * self-perpetuate into a server-action loop.
 */
export default function CaseViewRecorder({
  triggerEntityId,
}: Readonly<{ triggerEntityId: string }>) {
  const recordedRef = useRef(false);

  useEffect(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    void ensureForwardReciprocityPrompt({
      trigger: 'BROWSED_CASE',
      triggerEntityId,
    });
  }, [triggerEntityId]);

  return null;
}
