import { z } from 'zod';
import { hashStable, canonicalTimestamp, stableStringify } from '../phase1/contracts';

export const PHASE4_LIMITS = Object.freeze({
  maxProjectionNodes: 10_000,
  maxProjectionEdges: 20_000,
  maxProjectionBatch: 1_000,
  maxStartNodes: 32,
  maxTraversalDepth: 4,
  maxPathDepth: 6,
  maxPaths: 16,
  maxNeighborhoodNodes: 500,
  maxNeighborhoodEdges: 2_000,
  maxExplainEdges: 64,
  maxPayloadBytes: 512 * 1024,
  maxTextBytes: 1_000,
});
export const PHENOMENA_GRAPH_PROVIDERS = ['LOCAL_RELATIONAL_V1', 'CITY2GRAPH_ASYNC'] as const;
export type PhenomenaGraphProvider = (typeof PHENOMENA_GRAPH_PROVIDERS)[number];

const boundedText = z.string().min(1).max(PHASE4_LIMITS.maxTextBytes).refine(
  (value) => new TextEncoder().encode(value).byteLength <= PHASE4_LIMITS.maxTextBytes,
  'Text exceeds the byte budget',
);
const key = z.string().min(1).max(192).regex(/^[^\p{Cc}]+$/u, 'Graph keys cannot contain control characters');
const projectionSlug = z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const finiteCoordinate = (minimum: number, maximum: number) => z.number().min(minimum).max(maximum);
const timestamp = (field: string) => z.string().max(64).transform((value) => canonicalTimestamp(value, field));
const evidenceClass = z.enum(['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED']);

export const graphProvenanceSchema = z.object({
  sourceVersionId: boundedText,
  method: boundedText,
  sourceLocator: boundedText.optional(),
  parametersHash: z.string().regex(/^[a-f0-9]{64}$/iu).optional(),
  caveats: z.array(boundedText).max(8).default([]),
}).strict();
export type PhenomenaGraphProvenance = z.output<typeof graphProvenanceSchema>;

const graphNodeSchema = z.object({
  nodeKey: key,
  label: boundedText,
  nodeType: boundedText.max(96),
  latitude: finiteCoordinate(-90, 90).nullable().default(null),
  longitude: finiteCoordinate(-180, 180).nullable().default(null),
  evidenceClass: evidenceClass.default('INFERRED'),
  provenance: graphProvenanceSchema,
}).superRefine((node, context) => {
  if ((node.latitude === null) !== (node.longitude === null)) {
    context.addIssue({ code: 'custom', message: 'Graph node coordinates must be supplied as a pair' });
  }
});
export type PhenomenaGraphNodeInput = z.input<typeof graphNodeSchema>;
export type PhenomenaGraphNodeRecord = z.output<typeof graphNodeSchema>;

const graphEdgeSchema = z.object({
  sourceNodeKey: key,
  targetNodeKey: key,
  relationType: boundedText.max(96),
  weight: z.number().optional(),
  confidence: z.number().min(0).max(1).optional(),
  evidenceClass: evidenceClass.default('INFERRED'),
  explanation: boundedText.max(1_000).optional(),
  provenance: graphProvenanceSchema,
  validFrom: timestamp('edge.validFrom').optional(),
  validTo: timestamp('edge.validTo').optional(),
}).superRefine((edge, context) => {
  if (edge.sourceNodeKey === edge.targetNodeKey) context.addIssue({ code: 'custom', message: 'Graph edges cannot be self-loops' });
  if (edge.validFrom !== undefined && edge.validTo !== undefined && edge.validFrom >= edge.validTo) {
    context.addIssue({ code: 'custom', message: 'Graph edge validFrom must precede validTo' });
  }
});
export type PhenomenaGraphEdgeInput = z.input<typeof graphEdgeSchema>;
export type PhenomenaGraphEdgeRecord = z.output<typeof graphEdgeSchema>;

export const graphProjectionInputSchema = z.object({
  datasetVersionId: boundedText,
  projectionSlug,
  provider: z.enum(PHENOMENA_GRAPH_PROVIDERS).default('LOCAL_RELATIONAL_V1'),
  nodes: z.array(graphNodeSchema).min(1).max(PHASE4_LIMITS.maxProjectionNodes),
  edges: z.array(graphEdgeSchema).max(PHASE4_LIMITS.maxProjectionEdges),
});
export type PhenomenaGraphProjectionInput = z.input<typeof graphProjectionInputSchema>;
export type ParsedPhenomenaGraphProjectionInput = z.output<typeof graphProjectionInputSchema>;

export const graphDirectionSchema = z.enum(['OUTBOUND', 'INBOUND']);
export type PhenomenaGraphDirection = z.infer<typeof graphDirectionSchema>;

const queryBaseSchema = z.object({
  datasetVersionId: boundedText,
  projectionSlug,
});

export const graphNeighborhoodRequestSchema = queryBaseSchema.extend({
  startNodeKeys: z.array(key).min(1).max(PHASE4_LIMITS.maxStartNodes),
  depth: z.number().int().min(0).max(PHASE4_LIMITS.maxTraversalDepth).default(PHASE4_LIMITS.maxTraversalDepth),
  direction: graphDirectionSchema.default('OUTBOUND'),
  maxNodes: z.number().int().min(1).max(PHASE4_LIMITS.maxNeighborhoodNodes).default(PHASE4_LIMITS.maxNeighborhoodNodes),
  maxEdges: z.number().int().min(1).max(PHASE4_LIMITS.maxNeighborhoodEdges).default(PHASE4_LIMITS.maxNeighborhoodEdges),
});
export type ParsedPhenomenaGraphNeighborhoodRequest = z.output<typeof graphNeighborhoodRequestSchema>;

export const graphPathRequestSchema = queryBaseSchema.extend({
  fromNodeKey: key,
  toNodeKey: key,
  maxDepth: z.number().int().min(1).max(PHASE4_LIMITS.maxPathDepth).default(PHASE4_LIMITS.maxPathDepth),
  maxPaths: z.number().int().min(1).max(PHASE4_LIMITS.maxPaths).default(PHASE4_LIMITS.maxPaths),
});
export type ParsedPhenomenaGraphPathRequest = z.output<typeof graphPathRequestSchema>;

export const graphExplainRequestSchema = queryBaseSchema.extend({
  sourceNodeKey: key,
  targetNodeKey: key,
  relationType: boundedText.max(96),
});
export type ParsedPhenomenaGraphExplainRequest = z.output<typeof graphExplainRequestSchema>;

export const canvasBindingRequestSchema = z.object({
  datasetVersionId: boundedText,
  projectionSlug,
  selectedNodeKeys: z.array(key).min(1).max(PHASE4_LIMITS.maxNeighborhoodNodes),
  includeRelations: z.boolean().default(true),
});
export type ParsedPhenomenaCanvasBindingRequest = z.output<typeof canvasBindingRequestSchema>;

export class PhenomenaGraphQueryError extends Error {
  constructor(
    public readonly code: 'PROJECTION_INVALID' | 'QUERY_INVALID' | 'QUERY_LIMIT_EXCEEDED' | 'VERSION_NOT_QUERYABLE' | 'PROVIDER_UNAVAILABLE',
    message: string,
  ) {
    super(message);
    this.name = 'PhenomenaGraphQueryError';
  }
}

function compareNodes(left: PhenomenaGraphNodeRecord, right: PhenomenaGraphNodeRecord): number {
  return left.nodeKey.localeCompare(right.nodeKey);
}

function compareEdges(left: PhenomenaGraphEdgeRecord, right: PhenomenaGraphEdgeRecord): number {
  return stableStringify([
    left.sourceNodeKey,
    left.targetNodeKey,
    left.relationType,
  ]).localeCompare(stableStringify([
    right.sourceNodeKey,
    right.targetNodeKey,
    right.relationType,
  ]));
}

export function parseGraphProjectionInput(input: unknown): ParsedPhenomenaGraphProjectionInput {
  const parsed = graphProjectionInputSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaGraphQueryError('PROJECTION_INVALID', parsed.error.issues[0]?.message ?? 'Graph projection is invalid');
  if (parsed.data.provider !== 'LOCAL_RELATIONAL_V1') throw new PhenomenaGraphQueryError('PROVIDER_UNAVAILABLE', 'City2Graph projections require a separately approved asynchronous provider');
  const nodeKeys = assertUniqueNodeKeys(parsed.data.nodes);
  assertUniqueEdgeKeys(parsed.data.edges, nodeKeys);
  return {
    ...parsed.data,
    nodes: [...parsed.data.nodes].sort(compareNodes),
    edges: [...parsed.data.edges].sort(compareEdges),
  };
}

function assertUniqueNodeKeys(nodes: readonly PhenomenaGraphNodeRecord[]): Set<string> {
  const nodeKeys = new Set<string>();
  for (const node of nodes) {
    if (nodeKeys.has(node.nodeKey)) throw new PhenomenaGraphQueryError('PROJECTION_INVALID', 'Graph node keys must be unique');
    nodeKeys.add(node.nodeKey);
  }
  return nodeKeys;
}

function assertUniqueEdgeKeys(edges: readonly PhenomenaGraphEdgeRecord[], nodeKeys: ReadonlySet<string>): void {
  const edgeKeys = new Set<string>();
  for (const edge of edges) {
    if (!nodeKeys.has(edge.sourceNodeKey) || !nodeKeys.has(edge.targetNodeKey)) {
      throw new PhenomenaGraphQueryError('PROJECTION_INVALID', 'Graph edges must reference nodes in the same projection');
    }
    const edgeKey = stableStringify([edge.sourceNodeKey, edge.targetNodeKey, edge.relationType]);
    if (edgeKeys.has(edgeKey)) throw new PhenomenaGraphQueryError('PROJECTION_INVALID', 'Graph edge keys must be unique');
    edgeKeys.add(edgeKey);
  }
}

export function canonicalGraphProjectionHash(input: ParsedPhenomenaGraphProjectionInput): string {
  return hashStable({
    datasetVersionId: input.datasetVersionId,
    projectionSlug: input.projectionSlug,
    nodes: input.nodes,
    edges: input.edges,
    provider: input.provider,
  });
}

export function parseNeighborhoodRequest(input: unknown): ParsedPhenomenaGraphNeighborhoodRequest {
  const parsed = graphNeighborhoodRequestSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaGraphQueryError('QUERY_INVALID', parsed.error.issues[0]?.message ?? 'Neighborhood request is invalid');
  const startNodeKeys = [...new Set(parsed.data.startNodeKeys)].sort((left, right) => left.localeCompare(right));
  return { ...parsed.data, startNodeKeys };
}

export function parsePathRequest(input: unknown): ParsedPhenomenaGraphPathRequest {
  const parsed = graphPathRequestSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaGraphQueryError('QUERY_INVALID', parsed.error.issues[0]?.message ?? 'Path request is invalid');
  return parsed.data;
}

export function parseExplainRequest(input: unknown): ParsedPhenomenaGraphExplainRequest {
  const parsed = graphExplainRequestSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaGraphQueryError('QUERY_INVALID', parsed.error.issues[0]?.message ?? 'Explain request is invalid');
  return parsed.data;
}
