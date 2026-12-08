import { hashStable, stableStringify, canonicalTimestamp } from '../phase1/contracts';
import { z } from 'zod';

export const PHASE2_LIMITS = Object.freeze({
  maxDepth: 8,
  maxLeaves: 64,
  maxScalarLength: 256,
  maxOrBranches: 8,
  maxPointRows: 5_000,
  maxGridCells: 10_000,
  maxPointPayloadBytes: 512 * 1024,
});

export const PHENOMENA_LAYER_RENDERERS = ['POINTS', 'GRID'] as const;
export type PhenomenaLayerRenderer = (typeof PHENOMENA_LAYER_RENDERERS)[number];
export const PHENOMENA_QUERY_MODES = ['POINTS', 'GRID'] as const;
export type PhenomenaQueryMode = (typeof PHENOMENA_QUERY_MODES)[number];

const boundedText = z.string().min(1).max(PHASE2_LIMITS.maxScalarLength).refine((value) => new TextEncoder().encode(value).byteLength <= PHASE2_LIMITS.maxScalarLength, 'Text exceeds the byte budget');
const finiteCoordinate = (minimum: number, maximum: number) => z.number().min(minimum).max(maximum);

export const viewportSchema = z.object({
  west: finiteCoordinate(-180, 180),
  south: finiteCoordinate(-90, 90),
  east: finiteCoordinate(-180, 180),
  north: finiteCoordinate(-90, 90),
}).superRefine((viewport, context) => {
  if (viewport.west >= viewport.east) context.addIssue({ code: 'custom', message: 'Viewport must not cross the antimeridian' });
  if (viewport.south >= viewport.north) context.addIssue({ code: 'custom', message: 'Viewport south must be below north' });
});
export type PhenomenaViewport = z.infer<typeof viewportSchema>;

const indicatorLeafSchema = z.object({
  kind: z.literal('indicator'),
  values: z.array(boundedText).min(1).max(PHASE2_LIMITS.maxOrBranches),
});
const unitLeafSchema = z.object({
  kind: z.literal('unit'),
  values: z.array(boundedText).min(1).max(PHASE2_LIMITS.maxOrBranches),
});
const taxonomyLeafSchema = z.object({
  kind: z.literal('taxonomy'),
  values: z.array(boundedText).min(1).max(PHASE2_LIMITS.maxOrBranches),
});
const numericRangeLeafSchema = z.object({
  kind: z.literal('numericRange'),
  min: z.number().optional(),
  max: z.number().optional(),
}).superRefine((range, context) => {
  if (range.min === undefined && range.max === undefined) context.addIssue({ code: 'custom', message: 'Numeric range needs a minimum or maximum' });
  if (range.min !== undefined && range.max !== undefined && range.min > range.max) context.addIssue({ code: 'custom', message: 'Numeric range minimum exceeds maximum' });
});
const missingStateLeafSchema = z.object({
  kind: z.literal('missingState'),
  values: z.array(z.enum(['COMPLETE', 'PARTIAL', 'MISSING', 'UNKNOWN', 'NOT_APPLICABLE', 'SUPPRESSED'])).min(1).max(PHASE2_LIMITS.maxOrBranches),
});
const evidenceLeafSchema = z.object({
  kind: z.literal('evidenceClass'),
  values: z.array(z.enum(['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED'])).min(1).max(PHASE2_LIMITS.maxOrBranches),
});
const viewportLeafSchema = z.object({ kind: z.literal('viewport'), viewport: viewportSchema });
const validTimeOverlapLeafSchema = z.object({
  kind: z.literal('validTimeOverlap'),
  from: z.string().max(64).transform((value) => canonicalTimestamp(value, 'filter.from')),
  to: z.string().max(64).transform((value) => canonicalTimestamp(value, 'filter.to')),
}).superRefine((range, context) => {
  if (range.from >= range.to) context.addIssue({ code: 'custom', message: 'Filter time range must have from before to' });
});

const filterLeafSchema = z.discriminatedUnion('kind', [
  indicatorLeafSchema,
  unitLeafSchema,
  taxonomyLeafSchema,
  numericRangeLeafSchema,
  missingStateLeafSchema,
  evidenceLeafSchema,
  viewportLeafSchema,
  validTimeOverlapLeafSchema,
]);

export type PhenomenaFilterLeaf = z.infer<typeof filterLeafSchema>;
export type PhenomenaFilterNode = PhenomenaFilterLeaf | { op: 'AND' | 'OR'; children: PhenomenaFilterNode[] } | { op: 'NOT'; child: PhenomenaFilterNode };

const filterNodeSchema: z.ZodType<PhenomenaFilterNode> = z.lazy(() => z.union([
  filterLeafSchema,
  z.object({ op: z.enum(['AND', 'OR']), children: z.array(filterNodeSchema).min(1).max(PHASE2_LIMITS.maxOrBranches) }),
  z.object({ op: z.literal('NOT'), child: filterNodeSchema }),
]));

export const filterAstSchema = filterNodeSchema;

export const layerManifestSchema = z.object({
  slug: z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  title: z.string().min(1).max(240),
  renderer: z.enum(PHENOMENA_LAYER_RENDERERS),
  allowedIndicators: z.array(boundedText).max(128).optional(),
  defaultCellSize: z.number().positive().max(180).optional(),
  maxGridCells: z.number().int().min(1).max(PHASE2_LIMITS.maxGridCells).optional(),
  attribution: z.string().max(1_000).optional(),
  capabilities: z.array(z.enum(['indicator', 'taxonomy', 'unit', 'numericRange', 'missingState', 'evidenceClass', 'viewport', 'validTimeOverlap'])).max(16).default([]),
});
export type PhenomenaLayerManifest = z.infer<typeof layerManifestSchema>;

export const savedViewInputSchema = z.object({
  datasetVersionId: boundedText,
  layerSlug: z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  name: z.string().min(1).max(160),
  viewport: viewportSchema,
  filterAst: filterAstSchema,
  style: z.record(z.string().max(64), boundedText).optional(),
});
export type PhenomenaSavedViewInput = z.input<typeof savedViewInputSchema>;

export const queryRequestSchema = z.object({
  datasetVersionId: boundedText,
  layerSlug: z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  mode: z.enum(PHENOMENA_QUERY_MODES),
  filterAst: filterAstSchema.optional(),
  limit: z.number().int().min(1).max(PHASE2_LIMITS.maxPointRows).default(1_000),
  cursor: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/u).optional(),
  cellSize: z.number().positive().max(180).optional(),
  includeCount: z.boolean().default(false),
});
export type PhenomenaQueryRequest = z.input<typeof queryRequestSchema>;
export type ParsedPhenomenaQueryRequest = z.output<typeof queryRequestSchema>;

function compareCanonical(left: PhenomenaFilterNode, right: PhenomenaFilterNode): number {
  return stableStringify(left).localeCompare(stableStringify(right));
}

export function filterComplexity(node: PhenomenaFilterNode): { depth: number; leaves: number; maxOrBranches: number } {
  if ('kind' in node) return { depth: 1, leaves: 1, maxOrBranches: 0 };
  const children = 'children' in node ? node.children : [node.child];
  const childComplexities = children.map(filterComplexity);
  return {
    depth: 1 + Math.max(...childComplexities.map((value) => value.depth)),
    leaves: childComplexities.reduce((sum, value) => sum + value.leaves, 0),
    maxOrBranches: 'children' in node && node.op === 'OR' ? Math.max(node.children.length, ...childComplexities.map((value) => value.maxOrBranches)) : Math.max(...childComplexities.map((value) => value.maxOrBranches)),
  };
}

export function assertFilterBudget(node: PhenomenaFilterNode): PhenomenaFilterNode {
  const complexity = filterComplexity(node);
  if (complexity.depth > PHASE2_LIMITS.maxDepth) throw new RangeError('Phenomena filter exceeds the maximum AST depth');
  if (complexity.leaves > PHASE2_LIMITS.maxLeaves) throw new RangeError('Phenomena filter exceeds the maximum leaf count');
  if (complexity.maxOrBranches > PHASE2_LIMITS.maxOrBranches) throw new RangeError('Phenomena filter exceeds the maximum OR branch count');
  return node;
}

export function canonicalizeFilter(input: unknown): PhenomenaFilterNode {
  const parsed = filterAstSchema.parse(input);
  assertFilterBudget(parsed);
  if ('kind' in parsed) {
    if (parsed.kind === 'indicator' || parsed.kind === 'taxonomy' || parsed.kind === 'unit' || parsed.kind === 'missingState' || parsed.kind === 'evidenceClass') return { ...parsed, values: [...new Set(parsed.values)].sort((left, right) => left.localeCompare(right)) } as PhenomenaFilterNode;
    return parsed;
  }
  if ('children' in parsed) {
    const children = parsed.children.map(canonicalizeFilter).sort(compareCanonical);
    return { ...parsed, children };
  }
  return { op: 'NOT', child: canonicalizeFilter(parsed.child) };
}

export function parseQueryRequest(input: unknown): ParsedPhenomenaQueryRequest {
  const parsed = queryRequestSchema.parse(input);
  return { ...parsed, filterAst: parsed.filterAst ? canonicalizeFilter(parsed.filterAst) : undefined };
}

export function canonicalQueryHash(request: ParsedPhenomenaQueryRequest, layerVersion = 'unresolved'): string {
  return hashStable({
    datasetVersionId: request.datasetVersionId,
    layerSlug: request.layerSlug,
    layerVersion,
    mode: request.mode,
    filterAst: request.filterAst ? canonicalizeFilter(request.filterAst) : null,
    limit: request.limit,
    cellSize: request.cellSize ?? null,
    includeCount: request.includeCount,
    audience: 'PUBLIC_NON_PERSONAL',
  });
}

export class PhenomenaQueryError extends Error {
  constructor(public readonly code: 'FILTER_INVALID' | 'FILTER_UNSUPPORTED' | 'QUERY_LIMIT_EXCEEDED' | 'LAYER_NOT_QUERYABLE' | 'VERSION_NOT_QUERYABLE', message: string) {
    super(message);
    this.name = 'PhenomenaQueryError';
  }
}
