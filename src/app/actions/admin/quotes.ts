'use server';

import { logActionError } from '@/lib/action-logger';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { drainBatches } from '@/lib/prisma-batch';
import { revalidatePath } from 'next/cache';

// --- Bulk import helpers ---

interface RawRow {
  text: string;
  author: string;
  source?: string;
}

interface ValidRow {
  text: string;
  author: string;
  source: string | null;
}

/** RFC4180-ish tokenizer: splits a CSV line respecting double-quoted fields. */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') { inQuotes = false; }
      else { field += ch; }
    } else if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { fields.push(field); field = ''; }
      else { field += ch; }
    i++;
  }
  fields.push(field);
  return fields;
}

/** Parse CSV payload (requires header: text,author[,source]). */
function parseCsvPayload(payload: string): RawRow[] {
  const lines = payload.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const ti = header.indexOf('text');
  const ai = header.indexOf('author');
  const si = header.indexOf('source');
  if (ti === -1 || ai === -1) return [];
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    return { text: cols[ti]?.trim() ?? '', author: cols[ai]?.trim() ?? '', source: si === -1 ? undefined : cols[si]?.trim() };
  });
}

/** Parse JSON payload (array of objects with text, author, optional source). */
function parseJsonPayload(payload: string): RawRow[] {
  try {
    const parsed: unknown = JSON.parse(payload);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      if (typeof item !== 'object' || item === null) return { text: '', author: '' };
      const r = item as Record<string, unknown>;
      return { text: String(r['text'] ?? '').trim(), author: String(r['author'] ?? '').trim(), source: r['source'] ? String(r['source']).trim() : undefined }; // NOSONAR(S6551) — intentional String() coercion of untyped JSON fields; index access is required on an unknown-valued record
    });
  } catch { return []; }
}

/** Returns a ValidRow if text and author are non-empty, null otherwise. */
function validateRow(raw: RawRow): ValidRow | null {
  if (!raw.text || !raw.author) return null;
  return { text: raw.text, author: raw.author, source: raw.source?.trim() || null };
}

/** Normalize a (text, author) pair to a lowercase dedup key. */
function dedupKey(text: string, author: string): string {
  return `${text.toLowerCase()}||${author.toLowerCase()}`;
}

export interface ImportResult {
  created: number;
  skipped: number;
  invalid: number;
}

interface ValidationResult {
  valid: ValidRow[];
  invalid: number;
}

/** Partition raw rows into valid and invalid. */
function partitionRows(rawRows: RawRow[]): ValidationResult {
  const valid: ValidRow[] = [];
  let invalid = 0;
  for (const raw of rawRows) {
    const v = validateRow(raw);
    if (v) { valid.push(v); } else { invalid++; }
  }
  return { valid, invalid };
}

interface DedupResult {
  toCreate: ValidRow[];
  skipped: number;
}

/** Remove rows already in DB or seen earlier in the payload. */
function deduplicateRows(validated: ValidRow[], existingKeys: Set<string>): DedupResult {
  const toCreate: ValidRow[] = [];
  const seenKeys = new Set<string>();
  let skipped = 0;
  for (const row of validated) {
    const key = dedupKey(row.text, row.author);
    if (existingKeys.has(key) || seenKeys.has(key)) { skipped++; continue; }
    seenKeys.add(key);
    toCreate.push(row);
  }
  return { toCreate, skipped };
}

/**
 * Bulk-import quotes from a CSV or JSON payload.
 * Deduplicates against existing rows by (text+author) and within the payload itself.
 * Returns counts of created / skipped / invalid rows.
 */
export async function adminImportQuotesAction(
  payload: string,
  format: 'csv' | 'json',
): Promise<{ success: true; data: ImportResult } | { success: false; error: string }> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false, error: 'common:errors.unauthorized' };
  }

  const rawRows = format === 'csv' ? parseCsvPayload(payload) : parseJsonPayload(payload);
  if (rawRows.length === 0) {
    return { success: false, error: 'admin:quotes.import.errorEmpty' };
  }

  const { valid, invalid } = partitionRows(rawRows);
  // Cursor-batched full scan: same dedup key set, bounded memory.
  const existingKeys = new Set<string>();
  await drainBatches(
    500,
    (cursor) =>
      prisma.quote.findMany({
        orderBy: { id: 'asc' },
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: 500,
        select: { id: true, text: true, author: true },
      }),
    (page) => {
      for (const q of page) existingKeys.add(dedupKey(q.text, q.author));
    },
  );
  const { toCreate, skipped } = deduplicateRows(valid, existingKeys);

  try {
    const created = toCreate.length > 0 ? (await prisma.quote.createMany({ data: toCreate })).count : 0;
    await createAuditLog({
      userId: auth.data.id,
      action: 'DATA_IMPORT',
      entityType: 'Quote',
      entityId: 'bulk',
      metadata: { created, skipped, invalid, format },
    });
    revalidatePath('/admin/quotes');
    return { success: true, data: { created, skipped, invalid } };
  } catch (error) {
    logActionError('[admin/quotes] Import failed', error);
    return { success: false, error: 'admin:quotes.import.errorFailed' };
  }
}

export async function adminGetQuotesAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const quotes = await prisma.quote.findMany({
    take: 250,
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    select: { id: true, text: true, author: true, source: true, isActive: true, createdAt: true, updatedAt: true },
  });

  return { success: true as const, data: quotes };
}

export async function adminCreateQuoteAction(
  text: string,
  author: string,
  source?: string,
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  if (!text.trim() || !author.trim()) {
    return { success: false as const, error: 'Text and author are required' };
  }

  try {
    const quote = await prisma.quote.create({
      data: { text: text.trim(), author: author.trim(), source: source?.trim() || null },
    });
    revalidatePath('/admin/quotes');
    return { success: true as const, data: quote };
  } catch (error) {
    logActionError('[admin/quotes] Create failed', error);
    return { success: false as const, error: 'Failed to create quote' };
  }
}

export async function adminUpdateQuoteAction(
  id: string,
  data: { text?: string; author?: string; source?: string | null; isActive?: boolean },
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  try {
    const quote = await prisma.quote.update({ where: { id }, data });
    revalidatePath('/admin/quotes');
    return { success: true as const, data: quote };
  } catch (error) {
    logActionError('[admin/quotes] Update failed', error);
    return { success: false as const, error: 'Failed to update quote' };
  }
}

export async function adminDeleteQuoteAction(id: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  try {
    await prisma.quote.delete({ where: { id } });
    revalidatePath('/admin/quotes');
    return { success: true as const };
  } catch (error) {
    logActionError('[admin/quotes] Delete failed', error);
    return { success: false as const, error: 'Failed to delete quote' };
  }
}
