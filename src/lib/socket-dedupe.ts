/**
 * Transient single-instance idempotency for message sends.
 *
 * Both the socket `send-message` path (server.ts) and the `sendMessageAction`
 * fallback share this in-process map: every send carries a client-generated
 * UUID `clientMessageId`, and a retry of the same key inside the TTL window
 * resolves to the already-inserted row instead of double-inserting.
 *
 * Explicitly transient: a process restart inside the window loses the map, so
 * a retry after a restart can still double-insert. That residual is accepted
 * for the single-instance launch; the persistent `clientMessageId` unique
 * column is a documented follow-up (see the wave-3 plan Deferred section).
 * No migration ships with this slice.
 */

// Maximum distinct send keys retained per process. At ~150 concurrent users
// each retrying a handful of in-flight sends, 1000 entries is ~100x headroom
// while keeping the map trivially small (a few hundred KB worst case).
export const SOCKET_DEDUPE_MAX_ENTRIES = 1000;

// Retry window: socket.io reconnect backoff caps at 10s (socket.ts), so a
// 10-minute window covers every same-process retry storm with wide margin
// without pinning memory for stale keys.
export const SOCKET_DEDUPE_TTL_MS = 10 * 60 * 1000;

const MAX_KEY_PART_LENGTH = 191;

interface DedupeEntry {
  messageId: string;
  seenAt: number;
}

const seenBySenderAndKey = new Map<string, DedupeEntry>();

function dedupeMapKey(senderId: string, clientMessageId: string): string {
  return `${senderId}:${clientMessageId}`;
}

function isValidDedupeInput(senderId: string, clientMessageId: string): boolean {
  return (
    typeof senderId === 'string' &&
    senderId.length > 0 &&
    senderId.length <= MAX_KEY_PART_LENGTH &&
    typeof clientMessageId === 'string' &&
    clientMessageId.length > 0 &&
    clientMessageId.length <= MAX_KEY_PART_LENGTH
  );
}

function evictExpiredEntries(now: number): void {
  for (const [key, entry] of seenBySenderAndKey) {
    if (now - entry.seenAt > SOCKET_DEDUPE_TTL_MS) {
      seenBySenderAndKey.delete(key);
    }
  }
}

function evictOldestUntilWithinCap(): void {
  while (seenBySenderAndKey.size >= SOCKET_DEDUPE_MAX_ENTRIES) {
    const oldestKey = seenBySenderAndKey.keys().next();
    if (oldestKey.done) break;
    seenBySenderAndKey.delete(oldestKey.value);
  }
}

function readEntry(senderId: string, clientMessageId: string, now: number): DedupeEntry | null {
  if (!isValidDedupeInput(senderId, clientMessageId)) return null;
  const entry = seenBySenderAndKey.get(dedupeMapKey(senderId, clientMessageId));
  if (!entry) return null;
  if (now - entry.seenAt > SOCKET_DEDUPE_TTL_MS) {
    seenBySenderAndKey.delete(dedupeMapKey(senderId, clientMessageId));
    return null;
  }
  return entry;
}

/** True when this sender already submitted this key inside the TTL window. */
export function isDuplicateSocketMessage(
  senderId: string,
  clientMessageId: string | undefined,
  now: number = Date.now(),
): boolean {
  if (typeof clientMessageId !== 'string') return false;
  return readEntry(senderId, clientMessageId, now) !== null;
}

/** Record a successful insert so a retried key resolves to the same row. */
export function recordSocketMessageId(
  senderId: string,
  clientMessageId: string,
  messageId: string,
  now: number = Date.now(),
): void {
  if (!isValidDedupeInput(senderId, clientMessageId)) return;
  if (typeof messageId !== 'string' || messageId.length === 0) return;
  evictExpiredEntries(now);
  evictOldestUntilWithinCap();
  seenBySenderAndKey.set(dedupeMapKey(senderId, clientMessageId), { messageId, seenAt: now });
}

/** Resolve a retried key to the already-inserted row id, or null. */
export function getRecordedSocketMessageId(
  senderId: string,
  clientMessageId: string,
  now: number = Date.now(),
): string | null {
  return readEntry(senderId, clientMessageId, now)?.messageId ?? null;
}

export function getSocketDedupeSizeForTests(): number {
  return seenBySenderAndKey.size;
}

export function clearSocketDedupeForTests(): void {
  seenBySenderAndKey.clear();
}
