/**
 * Capped reconnect-resume helpers shared by the socket server and client.
 *
 * On (re)connect the client emits `resume` with the newest message id it
 * holds per open conversation; the server replays missed rows bounded to
 * SOCKET_RESUME_REPLAY_LIMIT (oldest-first) and otherwise tells the client to
 * refetch history via the existing `getMessagesAction` window (500 rows).
 */

// Replay bound: 50 rows keeps a days-offline resync to a single small query
// while fitting comfortably under the 500-row history window the client
// already refetches beyond the cap.
export const SOCKET_RESUME_REPLAY_LIMIT = 50;

export interface HeldMessageRef {
  id?: string;
}

const TEMP_ID_PREFIX = 'temp-';
const FALLBACK_ID_PREFIX = 'cid-';

/** Newest durable (non-optimistic) message id held by the client, if any. */
export function getNewestHeldMessageId(messages: readonly HeldMessageRef[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const id = messages[index]?.id;
    if (typeof id !== 'string' || id.length === 0) continue;
    if (id.startsWith(TEMP_ID_PREFIX)) continue;
    return id;
  }
  return null;
}

/**
 * True when the missed window exceeds the replay cap and the client must
 * fall back to the full history refetch. The server probes with limit + 1
 * rows, so any count above the cap means truncation.
 */
export function shouldFallbackToHistoryRefetch(candidateRowCount: number): boolean {
  return candidateRowCount > SOCKET_RESUME_REPLAY_LIMIT;
}

/** Merge a resume replay into held messages without duplicating by id. */
export function mergeResumeReplay<T extends HeldMessageRef>(
  current: readonly T[],
  replayed: readonly T[],
): T[] {
  if (replayed.length === 0) return [...current];
  const heldIds = new Set(current.map((message) => message.id).filter((id) => typeof id === 'string'));
  const merged = [...current];
  for (const message of replayed) {
    if (typeof message.id === 'string' && heldIds.has(message.id)) continue;
    if (typeof message.id === 'string') heldIds.add(message.id);
    merged.push(message);
  }
  return merged;
}

/** Client-generated idempotency key carried on every send (both transports). */
export function newClientMessageId(): string {
  const cryptoRef = globalThis.crypto;
  if (cryptoRef && typeof cryptoRef.randomUUID === 'function') {
    return cryptoRef.randomUUID();
  }
  // Fallback for non-secure contexts only: the key is a best-effort dupe
  // suppressor, not a secret — a collision only risks a suppressed send that
  // resume/history refetch reconciles. // SAFE: non-security unique id
  return `${FALLBACK_ID_PREFIX}${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}
