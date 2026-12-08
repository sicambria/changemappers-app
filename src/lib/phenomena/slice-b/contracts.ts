import { hashStable, canonicalTimestamp } from '../phase1/contracts';
import { PHASE2_LIMITS } from '../phase2/contracts';
import { z } from 'zod';

export const PHENOMENA_SLICE_B_VERSIONS = Object.freeze({
  grid: 'phenomena-grid-v1',
  shareGrant: 'phenomena-share-grant-v1',
  canvasEvidence: 'phenomena-canvas-evidence-ref-v1',
});

// R2a tail (r2-lib-hygiene S1): PRIVATE grants were creatable but redeemable
// by nobody — resolveViewAccess serves owners without a grant and
// assertShareGrantLookup FORBIDDENs every non-REGISTERED audience. A sharer
// picking PRIVATE got a link that works for no one, so PRIVATE is removed;
// the lookup reject stays as the fail-closed backstop for legacy rows.
export const PHENOMENA_SHARE_AUDIENCES = ['REGISTERED'] as const;
export type PhenomenaShareAudience = (typeof PHENOMENA_SHARE_AUDIENCES)[number];
export const PHENOMENA_CANVAS_TARGETS = ['SYSTEMS', 'ENERGY'] as const;
export type PhenomenaCanvasTarget = (typeof PHENOMENA_CANVAS_TARGETS)[number];

export const PHENOMENA_SLICE_B_LIMITS = Object.freeze({
  maxGridIndex: 1_000,
  maxCount: 1_000_000,
  maxTextBytes: 1_000,
  maxRevocationVersion: 2_147_483_647,
  maxShareDays: 30,
  minShareMinutes: 5,
});

export function isPhenomenaSliceBEnabled(): boolean {
  return process.env.PHENOMENA_SLICE_B_ENABLED === 'true';
}

const identifier = z.string().min(1).max(192).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/u);
const layerSlug = z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const boundedText = z.string().min(1).max(PHENOMENA_SLICE_B_LIMITS.maxTextBytes).refine(
  (value) => new TextEncoder().encode(value).byteLength <= PHENOMENA_SLICE_B_LIMITS.maxTextBytes,
  'Text exceeds the byte budget',
);
const timestamp = (field: string) => z.string().max(64).transform((value) => canonicalTimestamp(value, field));
const finite = z.number();

const gridCellSchema = z.object({
  gridX: z.number().int().min(-PHENOMENA_SLICE_B_LIMITS.maxGridIndex).max(PHENOMENA_SLICE_B_LIMITS.maxGridIndex),
  gridY: z.number().int().min(-PHENOMENA_SLICE_B_LIMITS.maxGridIndex).max(PHENOMENA_SLICE_B_LIMITS.maxGridIndex),
  count: z.number().int().min(0).max(PHENOMENA_SLICE_B_LIMITS.maxCount),
  mean: finite.nullable(),
  min: finite.nullable(),
  max: finite.nullable(),
}).strict().superRefine((cell, context) => {
  if (cell.min !== null && cell.max !== null && cell.min > cell.max) {
    context.addIssue({ code: 'custom', message: 'Grid cell minimum exceeds maximum' });
  }
  if (cell.mean !== null && cell.min !== null && cell.mean < cell.min) {
    context.addIssue({ code: 'custom', message: 'Grid cell mean is below minimum' });
  }
  if (cell.mean !== null && cell.max !== null && cell.mean > cell.max) {
    context.addIssue({ code: 'custom', message: 'Grid cell mean exceeds maximum' });
  }
});
export type PhenomenaGridCellV1 = z.infer<typeof gridCellSchema>;

export const phenomenaGridResultSchema = z.object({
  version: z.literal(PHENOMENA_SLICE_B_VERSIONS.grid),
  datasetVersionId: identifier,
  layerSlug,
  cellSize: z.number().positive().max(180),
  queryHash: digest,
  provenanceHash: digest,
  cells: z.array(gridCellSchema).max(PHASE2_LIMITS.maxGridCells),
  truncated: z.boolean(),
  count: z.number().int().min(0).max(PHENOMENA_SLICE_B_LIMITS.maxCount).optional(),
}).strict();
export type PhenomenaGridResultV1 = z.infer<typeof phenomenaGridResultSchema>;

const shareGrantSchema = z.object({
  version: z.literal(PHENOMENA_SLICE_B_VERSIONS.shareGrant),
  savedViewId: identifier,
  datasetVersionId: identifier,
  layerSlug,
  viewHash: digest,
  ownerScopeHash: digest,
  audience: z.enum(PHENOMENA_SHARE_AUDIENCES),
  expiresAt: timestamp('share.expiresAt'),
  revocationVersion: z.number().int().min(0).max(PHENOMENA_SLICE_B_LIMITS.maxRevocationVersion),
}).strict();
export type PhenomenaShareGrantV1 = z.infer<typeof shareGrantSchema>;

const canvasEvidenceReferenceSchema = z.object({
  version: z.literal(PHENOMENA_SLICE_B_VERSIONS.canvasEvidence),
  targetCanvas: z.enum(PHENOMENA_CANVAS_TARGETS),
  savedViewId: identifier,
  datasetVersionId: identifier,
  layerSlug,
  viewHash: digest,
  queryHash: digest,
  provenanceHash: digest,
  evidenceClass: z.enum(['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED']),
  caveat: boundedText,
  sourceLocator: z.string().min(1).max(2_048).optional(),
  shareGrantHash: digest.optional(),
}).strict();
export type PhenomenaCanvasEvidenceReferenceV1 = z.infer<typeof canvasEvidenceReferenceSchema>;

export type PhenomenaSavedViewIdentity = Pick<PhenomenaShareGrantV1, 'savedViewId' | 'datasetVersionId' | 'layerSlug' | 'viewHash'>;

export class PhenomenaSliceBContractError extends Error {
  constructor(
    public readonly code: 'FEATURE_DISABLED' | 'GRID_INVALID' | 'GRID_DUPLICATE_CELL' | 'SHARE_INVALID' | 'SHARE_EXPIRED' | 'SHARE_REVOKED' | 'IDENTITY_MISMATCH' | 'CANVAS_EVIDENCE_INVALID',
    message: string,
  ) {
    super(message);
    this.name = 'PhenomenaSliceBContractError';
  }
}

export function assertPhenomenaSliceBEnabled(): void {
  if (!isPhenomenaSliceBEnabled()) throw new PhenomenaSliceBContractError('FEATURE_DISABLED', 'Phenomena Slice B is not enabled');
}

function parseContract<T>(schema: z.ZodType<T>, input: unknown, code: 'GRID_INVALID' | 'SHARE_INVALID' | 'CANVAS_EVIDENCE_INVALID'): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new PhenomenaSliceBContractError(code, parsed.error.issues[0]?.message ?? 'Phenomena Slice B contract is invalid');
  return parsed.data;
}

function cellKey(cell: PhenomenaGridCellV1): string {
  return cell.gridX + ':' + cell.gridY;
}

function compareCells(left: PhenomenaGridCellV1, right: PhenomenaGridCellV1): number {
  return left.gridX - right.gridX || left.gridY - right.gridY;
}

export function parsePhenomenaGridResult(input: unknown): PhenomenaGridResultV1 {
  const parsed = parseContract(phenomenaGridResultSchema, input, 'GRID_INVALID');
  const cells = [...parsed.cells].sort(compareCells);
  const seen = new Set<string>();
  for (const cell of cells) {
    const key = cellKey(cell);
    if (seen.has(key)) throw new PhenomenaSliceBContractError('GRID_DUPLICATE_CELL', 'Grid cell keys must be unique');
    seen.add(key);
  }
  return { ...parsed, cells };
}

export function canonicalPhenomenaGridHash(input: PhenomenaGridResultV1): string {
  const parsed = parsePhenomenaGridResult(input);
  return hashStable({
    version: parsed.version,
    datasetVersionId: parsed.datasetVersionId,
    layerSlug: parsed.layerSlug,
    cellSize: parsed.cellSize,
    queryHash: parsed.queryHash,
    provenanceHash: parsed.provenanceHash,
    cells: parsed.cells,
    truncated: parsed.truncated,
    count: parsed.count ?? null,
  });
}

export function parsePhenomenaShareGrant(input: unknown): PhenomenaShareGrantV1 {
  return parseContract(shareGrantSchema, input, 'SHARE_INVALID');
}

export function canonicalPhenomenaShareGrantHash(input: PhenomenaShareGrantV1): string {
  return hashStable(parsePhenomenaShareGrant(input));
}

function identityMatches(left: PhenomenaSavedViewIdentity, right: PhenomenaSavedViewIdentity): boolean {
  return left.savedViewId === right.savedViewId
    && left.datasetVersionId === right.datasetVersionId
    && left.layerSlug === right.layerSlug
    && left.viewHash === right.viewHash;
}

export function assertPhenomenaShareGrantMatchesView(grant: PhenomenaShareGrantV1, identity: PhenomenaSavedViewIdentity): void {
  if (!identityMatches(grant, identity)) throw new PhenomenaSliceBContractError('IDENTITY_MISMATCH', 'Share grant does not match the saved view identity');
}

export function assertPhenomenaShareGrantActive(grant: PhenomenaShareGrantV1, now: Date, currentRevocationVersion: number): void {
  if (!Number.isFinite(now.getTime())) throw new TypeError('Share validation requires a valid clock');
  if (Date.parse(grant.expiresAt) <= now.getTime()) throw new PhenomenaSliceBContractError('SHARE_EXPIRED', 'Share grant has expired');
  if (grant.revocationVersion !== currentRevocationVersion) throw new PhenomenaSliceBContractError('SHARE_REVOKED', 'Share grant has been revoked');
}

export function parsePhenomenaCanvasEvidenceReference(input: unknown): PhenomenaCanvasEvidenceReferenceV1 {
  return parseContract(canvasEvidenceReferenceSchema, input, 'CANVAS_EVIDENCE_INVALID');
}

export function canonicalPhenomenaCanvasEvidenceHash(input: PhenomenaCanvasEvidenceReferenceV1): string {
  return hashStable(parsePhenomenaCanvasEvidenceReference(input));
}

export function assertPhenomenaCanvasEvidenceMatchesView(reference: PhenomenaCanvasEvidenceReferenceV1, identity: PhenomenaSavedViewIdentity): void {
  if (!identityMatches(reference, identity)) throw new PhenomenaSliceBContractError('IDENTITY_MISMATCH', 'Canvas evidence reference does not match the saved view identity');
}
