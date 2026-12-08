/**
 * Cursor-batched full-scan drain for Prisma list queries.
 *
 * Contract: the caller's `fetchPage` must page with a stable id cursor
 * (`orderBy: { id: 'asc' }` + `...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})`
 * + `take`). The drain stops at the first short page or empty page, so a
 * concurrent insert can at most add one extra batch — never an infinite loop.
 *
 * Two further obligations on the caller: (1) the `take` passed to `drainBatches`
 * must equal the `take` used inside `fetchPage`, or a full page is mistaken for a
 * short one (early stop) or vice versa; (2) the cursor row (the last row of the
 * previous page) must still exist when the next page is fetched, because Prisma
 * cannot resolve a cursor to a deleted row and returns an empty page, which ends
 * the drain silently. Callers whose `onBatch` deletes or re-keys the rows they
 * paged over must drain by an immutable id and not by a column they mutate.
 *
 * Disposition (verified 2026-11-15, `fleet-wsg-c-silent-truncation-caps`): the
 * cursor-row assumption HOLDS for all four consumers. process-scheduled-deletions
 * pages `user` and erasure is an update (`deletedAt` set, row survives; related
 * rows are hard-deleted, never `user`). location-precision flips a `where`
 * column (`locationPrecision` EXACT→REGION) but only for rows in the
 * just-fetched page, which the cursor then advances past; the cursor row
 * itself always survives (update, never delete).
 * community-health pages `community` read-only (writes go to `notification`
 * and `communityHealthSnapshot`).
 * admin/quotes accumulates into a Set in-drain and `createMany`s after the drain.
 */
export interface BatchDrainResult {
  batches: number;
  total: number;
}

export async function drainBatches<T extends { id: string }>(
  take: number,
  fetchPage: (cursor: string | undefined) => Promise<T[]>,
  onBatch: (rows: T[]) => Promise<void> | void,
): Promise<BatchDrainResult> {
  let cursor: string | undefined;
  let batches = 0;
  let total = 0;
  for (;;) {
    const rows = await fetchPage(cursor);
    if (rows.length === 0) break;
    batches += 1;
    total += rows.length;
    await onBatch(rows);
    if (rows.length < take) break;
    cursor = rows.at(-1)!.id;
  }
  return { batches, total };
}
