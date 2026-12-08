import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { canonicalTimestamp, hashStable } from '../phase1/contracts';
import {
  PHENOMENA_CANVAS_TARGETS,
  PHENOMENA_SHARE_AUDIENCES,
  PHENOMENA_SLICE_B_LIMITS,
  assertPhenomenaSliceBEnabled,
  type PhenomenaCanvasTarget,
  type PhenomenaSavedViewIdentity,
} from './contracts';

const identifier = z.string().min(1).max(192).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/u);
const token = z.string().min(32).max(96).regex(/^pbg1_[A-Za-z0-9_-]+$/u);
const timestamp = (field: string) => z.string().max(64).transform((value) => canonicalTimestamp(value, field));

export const shareGrantInputSchema = z.object({
  savedViewId: identifier,
  audience: z.enum(PHENOMENA_SHARE_AUDIENCES),
  expiresAt: timestamp('share.expiresAt').optional(),
}).strict();

export const shareGrantTokenSchema = z.object({ token }).strict();

export const gridQueryInputSchema = z.object({
  savedViewId: identifier,
  token: token.optional(),
  cellSize: z.number().positive().max(180).optional(),
  includeCount: z.boolean().default(false),
}).strict();

export const canvasEvidenceInputSchema = z.object({
  savedViewId: identifier,
  token: token.optional(),
  targetCanvas: z.enum(PHENOMENA_CANVAS_TARGETS),
  targetCanvasId: identifier,
  evidenceClass: z.enum(['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED']),
  caveat: z.string().min(1).max(PHENOMENA_SLICE_B_LIMITS.maxTextBytes),
  sourceLocator: z.string().min(1).max(2_048).optional(),
  cellSize: z.number().positive().max(180).optional(),
  includeCount: z.boolean().default(false),
}).strict();

export type ShareGrantInput = z.input<typeof shareGrantInputSchema>;
export type GridQueryInput = z.input<typeof gridQueryInputSchema>;
export type CanvasEvidenceInput = z.input<typeof canvasEvidenceInputSchema>;

export type PhenomenaSavedViewRecord = {
  id: string;
  ownerId: string;
  datasetVersionId: string;
  layerSlug: string;
  name: string;
  viewport: unknown;
  filterAst: unknown;
  style: unknown;
  shareRevocationVersion: number;
};

export function hashPhenomenaShareToken(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function issuePhenomenaShareToken(): { token: string; digest: string } {
  const tokenValue = `pbg1_${randomBytes(32).toString('base64url')}`;
  return { token: tokenValue, digest: hashPhenomenaShareToken(tokenValue) };
}

export function equalPhenomenaShareDigest(tokenValue: string, storedDigest: string): boolean {
  const actual = Buffer.from(hashPhenomenaShareToken(tokenValue), 'hex');
  const expected = Buffer.from(storedDigest, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function phenomenaViewIdentity(view: PhenomenaSavedViewRecord): PhenomenaSavedViewIdentity {
  return {
    savedViewId: view.id,
    datasetVersionId: view.datasetVersionId,
    layerSlug: view.layerSlug,
    viewHash: hashStable({
      datasetVersionId: view.datasetVersionId,
      layerSlug: view.layerSlug,
      name: view.name,
      viewport: view.viewport,
      filterAst: view.filterAst,
      style: view.style ?? null,
    }),
  };
}

export function normalizePhenomenaShareExpiry(input: string | undefined, now: Date): Date {
  const fallback = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1_000);
  const candidate = input ? new Date(input) : fallback;
  if (!Number.isFinite(candidate.getTime())) throw new RangeError('Share expiry must be a valid timestamp');
  const minimum = now.getTime() + PHENOMENA_SLICE_B_LIMITS.minShareMinutes * 60_000;
  const maximum = now.getTime() + PHENOMENA_SLICE_B_LIMITS.maxShareDays * 24 * 60 * 60 * 1_000;
  if (candidate.getTime() < minimum || candidate.getTime() > maximum) throw new RangeError('Share expiry must be within the bounded sharing window');
  return candidate;
}

export function canonicalPhenomenaShareExpiry(value: Date): string {
  return canonicalTimestamp(value.toISOString(), 'share.expiresAt');
}

export function assertPhenomenaRuntimeEnabled(): void {
  assertPhenomenaSliceBEnabled();
}

export function targetCanvasLabel(target: PhenomenaCanvasTarget): string {
  return target === 'SYSTEMS' ? 'systems canvas' : 'energy canvas';
}
