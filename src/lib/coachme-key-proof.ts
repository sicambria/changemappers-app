'use client';

import { getSessionHistory, verifyAccountPassword } from '@/app/actions/coachme';
import { hasVerifiableCiphertext, verifyKeyForRows } from '@/lib/coachme-crypto';
import type { CoachMeEncryptionModel } from '@/lib/coachme-crypto';

type Row = Record<string, unknown>;

/**
 * PBKDF2 derives a key for ANY password (STRONG), so prove it before unlocking or writing:
 * against ciphertext already stored (the rows at hand, then the user's session history) when
 * there is some, else against the account password (first-ever session, or legacy rows that
 * were stored as plaintext). Non-STRONG keys are unwrapped, never derived, so they prove themselves.
 */
export async function proveKey(
  key: CryptoKey,
  model: CoachMeEncryptionModel,
  password: string,
  knownRows: Row[] = [],
): Promise<boolean> {
  if (model !== 'STRONG') return true;
  if (hasVerifiableCiphertext(knownRows)) return verifyKeyForRows(knownRows, key);

  const history = await getSessionHistory();
  const historyRows = (history.success && history.data ? history.data : []) as Row[];
  if (hasVerifiableCiphertext(historyRows)) return verifyKeyForRows(historyRows, key);

  const check = await verifyAccountPassword(password);
  return check.success;
}
