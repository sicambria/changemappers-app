import { Prisma } from '@/lib/prisma';
import {
  PHASE4_LIMITS,
  canonicalGraphProjectionHash,
  parseExplainRequest,
  parseGraphProjectionInput,
  parseNeighborhoodRequest,
  parsePathRequest,
  type ParsedPhenomenaGraphExplainRequest,
  type ParsedPhenomenaGraphNeighborhoodRequest,
  type ParsedPhenomenaGraphProjectionInput,
  type PhenomenaGraphProvenance,
  PhenomenaGraphQueryError,
} from './contracts';

export type PhenomenaPhase4RepositoryClient = Pick<
  Prisma.TransactionClient,
  '$queryRaw' | 'phenomenaDatasetVersion' | 'phenomenaGraphNode' | 'phenomenaGraphEdge'
>;
type GraphNodeRow = { nodeKey: string; label: string; nodeType: string; latitude: number | null; longitude: number | null; evidenceClass: string; provenance: unknown };
type GraphEdgeRow = { id: string; sourceNodeKey: string; targetNodeKey: string; relationType: string; weight: number | null; confidence: number | null; evidenceClass: string; explanation: string | null; provenance: unknown; validFrom: Date | null; validTo: Date | null };
type TraversalRow = { nodeKey: string; depth: number };
type PathRow = { nodeKeys: string[]; edgeIds: string[]; depth: number };

export interface PhenomenaGraphNodeResult { nodeKey: string; label: string; nodeType: string; latitude: number | null; longitude: number | null; evidenceClass: string; provenance: unknown; depth?: number }
export interface PhenomenaGraphEdgeResult { id: string; sourceNodeKey: string; targetNodeKey: string; relationType: string; weight: number | null; confidence: number | null; evidenceClass: string; explanation: string | null; provenance: unknown; validFrom: string | null; validTo: string | null }
export interface PhenomenaGraphNeighborhoodResult { datasetVersionId: string; projectionSlug: string; nodes: PhenomenaGraphNodeResult[]; edges: PhenomenaGraphEdgeResult[]; truncated: boolean }
export interface PhenomenaGraphPathResult { nodes: PhenomenaGraphNodeResult[]; edges: PhenomenaGraphEdgeResult[]; depth: number }

async function assertPublicVersion(client: PhenomenaPhase4RepositoryClient, datasetVersionId: string): Promise<void> {
  const version = await client.phenomenaDatasetVersion.findUnique({
    where: { id: datasetVersionId },
    select: { importStatus: true, publicationState: true, dataset: { select: { classification: true } } },
  });
  if (version?.importStatus !== 'SUCCEEDED' || version?.publicationState !== 'PUBLISHED' || version?.dataset.classification !== 'PUBLIC_NON_PERSONAL') {
    throw new PhenomenaGraphQueryError('VERSION_NOT_QUERYABLE', 'Graph projections require a published public non-personal dataset version');
  }
}
function provenanceValue(value: PhenomenaGraphProvenance): Prisma.InputJsonValue { return value as Prisma.InputJsonValue; }

async function createProjectionRows(client: PhenomenaPhase4RepositoryClient, input: ParsedPhenomenaGraphProjectionInput): Promise<void> {
  await client.phenomenaGraphEdge.deleteMany({ where: { datasetVersionId: input.datasetVersionId, projectionSlug: input.projectionSlug } });
  await client.phenomenaGraphNode.deleteMany({ where: { datasetVersionId: input.datasetVersionId, projectionSlug: input.projectionSlug } });
  for (let index = 0; index < input.nodes.length; index += PHASE4_LIMITS.maxProjectionBatch) {
    const batch = input.nodes.slice(index, index + PHASE4_LIMITS.maxProjectionBatch);
    await client.phenomenaGraphNode.createMany({ data: batch.map((node) => ({
      datasetVersionId: input.datasetVersionId, projectionSlug: input.projectionSlug, nodeKey: node.nodeKey,
      label: node.label, nodeType: node.nodeType, latitude: node.latitude, longitude: node.longitude,
      evidenceClass: node.evidenceClass, provenance: provenanceValue(node.provenance),
    })) });
  }
  for (let index = 0; index < input.edges.length; index += PHASE4_LIMITS.maxProjectionBatch) {
    const batch = input.edges.slice(index, index + PHASE4_LIMITS.maxProjectionBatch);
    await client.phenomenaGraphEdge.createMany({ data: batch.map((edge) => ({
      datasetVersionId: input.datasetVersionId, projectionSlug: input.projectionSlug, sourceNodeKey: edge.sourceNodeKey,
      targetNodeKey: edge.targetNodeKey, relationType: edge.relationType, weight: edge.weight, confidence: edge.confidence,
      evidenceClass: edge.evidenceClass, explanation: edge.explanation, provenance: provenanceValue(edge.provenance),
      validFrom: edge.validFrom ? new Date(edge.validFrom) : null, validTo: edge.validTo ? new Date(edge.validTo) : null,
    })) });
  }
}

export async function replacePhenomenaGraphProjection(client: PhenomenaPhase4RepositoryClient, input: unknown) {
  const parsed = parseGraphProjectionInput(input);
  await assertPublicVersion(client, parsed.datasetVersionId);
  await createProjectionRows(client, parsed);
  return { projectionHash: canonicalGraphProjectionHash(parsed), nodeCount: parsed.nodes.length, edgeCount: parsed.edges.length };
}
function mapNode(row: GraphNodeRow, depth?: number): PhenomenaGraphNodeResult {
  return { nodeKey: row.nodeKey, label: row.label, nodeType: row.nodeType, latitude: row.latitude, longitude: row.longitude, evidenceClass: row.evidenceClass, provenance: row.provenance, ...(depth === undefined ? {} : { depth }) };
}
function mapEdge(row: GraphEdgeRow): PhenomenaGraphEdgeResult {
  return { id: row.id, sourceNodeKey: row.sourceNodeKey, targetNodeKey: row.targetNodeKey, relationType: row.relationType, weight: row.weight, confidence: row.confidence, evidenceClass: row.evidenceClass, explanation: row.explanation, provenance: row.provenance, validFrom: row.validFrom?.toISOString() ?? null, validTo: row.validTo?.toISOString() ?? null };
}
function boundNeighborhoodPayload(nodes: PhenomenaGraphNodeResult[], edges: PhenomenaGraphEdgeResult[]) {
  let boundedNodes = [...nodes]; let boundedEdges = [...edges]; let truncated = false;
  const fits = () => Buffer.byteLength(JSON.stringify({ nodes: boundedNodes, edges: boundedEdges }), 'utf8') <= PHASE4_LIMITS.maxPayloadBytes;
  while (!fits() && boundedEdges.length > 0) { boundedEdges = boundedEdges.slice(0, -1); truncated = true; }
  while (!fits() && boundedNodes.length > 0) {
    boundedNodes = boundedNodes.slice(0, -1);
    const allowed = new Set(boundedNodes.map((node) => node.nodeKey));
    boundedEdges = boundedEdges.filter((edge) => allowed.has(edge.sourceNodeKey) && allowed.has(edge.targetNodeKey)); truncated = true;
  }
  if (!fits()) throw new PhenomenaGraphQueryError('QUERY_LIMIT_EXCEEDED', 'Graph response exceeds the payload budget');
  return { nodes: boundedNodes, edges: boundedEdges, truncated };
}

async function loadNodes(client: PhenomenaPhase4RepositoryClient, datasetVersionId: string, projectionSlug: string, nodeKeys: readonly string[]): Promise<Map<string, GraphNodeRow>> {
  if (nodeKeys.length === 0) return new Map();
  const keys = Prisma.join(nodeKeys.map((value) => Prisma.sql`${value}`));
  const rows = await client.$queryRaw<GraphNodeRow[]>(Prisma.sql`
    SELECT n."nodeKey", n."label", n."nodeType", n."latitude", n."longitude", n."evidenceClass"::text AS "evidenceClass", n."provenance"
    FROM "PhenomenaGraphNode" n
    WHERE n."datasetVersionId" = ${datasetVersionId} AND n."projectionSlug" = ${projectionSlug} AND n."nodeKey" IN (${keys})
    ORDER BY n."nodeKey" LIMIT ${PHASE4_LIMITS.maxNeighborhoodNodes}`);
  return new Map(rows.map((row) => [row.nodeKey, row]));
}
async function loadEdges(client: PhenomenaPhase4RepositoryClient, datasetVersionId: string, projectionSlug: string, nodeKeys: readonly string[], request: ParsedPhenomenaGraphNeighborhoodRequest): Promise<GraphEdgeRow[]> {
  if (nodeKeys.length === 0) return [];
  const keys = Prisma.join(nodeKeys.map((value) => Prisma.sql`${value}`));
  const endpoint = request.direction === 'OUTBOUND' ? Prisma.sql`e."sourceNodeKey"` : Prisma.sql`e."targetNodeKey"`;
  return client.$queryRaw<GraphEdgeRow[]>(Prisma.sql`
    SELECT e."id", e."sourceNodeKey", e."targetNodeKey", e."relationType", e."weight", e."confidence", e."evidenceClass"::text AS "evidenceClass", e."explanation", e."provenance", e."validFrom", e."validTo"
    FROM "PhenomenaGraphEdge" e
    WHERE e."datasetVersionId" = ${datasetVersionId} AND e."projectionSlug" = ${projectionSlug}
      AND ${endpoint} IN (${keys}) AND e."sourceNodeKey" IN (${keys}) AND e."targetNodeKey" IN (${keys})
    ORDER BY e."sourceNodeKey", e."targetNodeKey", e."relationType" LIMIT ${request.maxEdges}`);
}

export async function queryPhenomenaGraphNeighborhood(client: PhenomenaPhase4RepositoryClient, input: unknown): Promise<PhenomenaGraphNeighborhoodResult> {
  const request = parseNeighborhoodRequest(input); await assertPublicVersion(client, request.datasetVersionId);
  const starts = Prisma.join(request.startNodeKeys.map((value) => Prisma.sql`(${value})`));
  const joinPredicate = request.direction === 'OUTBOUND' ? Prisma.sql`e."sourceNodeKey" = w."nodeKey"` : Prisma.sql`e."targetNodeKey" = w."nodeKey"`;
  const nextNode = request.direction === 'OUTBOUND' ? Prisma.sql`e."targetNodeKey"` : Prisma.sql`e."sourceNodeKey"`;
  const traversed = await client.$queryRaw<TraversalRow[]>(Prisma.sql`
    WITH RECURSIVE walk ("nodeKey", "depth", "visited") AS (
      SELECT s."nodeKey", 0, ARRAY[s."nodeKey"]::text[] FROM (VALUES ${starts}) AS s("nodeKey")
      UNION ALL
      SELECT ${nextNode}, w."depth" + 1, w."visited" || ${nextNode}
      FROM walk w JOIN "PhenomenaGraphEdge" e ON e."datasetVersionId" = ${request.datasetVersionId} AND e."projectionSlug" = ${request.projectionSlug} AND ${joinPredicate}
      WHERE w."depth" < ${request.depth} AND NOT (${nextNode} = ANY(w."visited"))
    )
    SELECT "nodeKey", MIN("depth")::integer AS "depth" FROM walk GROUP BY "nodeKey"
    ORDER BY MIN("depth"), "nodeKey" LIMIT ${request.maxNodes}`);
  const nodeKeys = traversed.map((row) => row.nodeKey);
  const nodeRows = await loadNodes(client, request.datasetVersionId, request.projectionSlug, nodeKeys);
  const edgeRows = await loadEdges(client, request.datasetVersionId, request.projectionSlug, nodeKeys, request);
  const nodes = traversed.flatMap((row) => { const node = nodeRows.get(row.nodeKey); return node ? [mapNode(node, row.depth)] : []; });
  return { datasetVersionId: request.datasetVersionId, projectionSlug: request.projectionSlug, ...boundNeighborhoodPayload(nodes, edgeRows.map(mapEdge)) };
}

async function loadEdgesByIds(client: PhenomenaPhase4RepositoryClient, datasetVersionId: string, projectionSlug: string, edgeIds: readonly string[]): Promise<Map<string, GraphEdgeRow>> {
  if (edgeIds.length === 0) return new Map();
  const ids = Prisma.join(edgeIds.map((value) => Prisma.sql`${value}`));
  const rows = await client.$queryRaw<GraphEdgeRow[]>(Prisma.sql`
    SELECT e."id", e."sourceNodeKey", e."targetNodeKey", e."relationType", e."weight", e."confidence", e."evidenceClass"::text AS "evidenceClass", e."explanation", e."provenance", e."validFrom", e."validTo"
    FROM "PhenomenaGraphEdge" e
    WHERE e."datasetVersionId" = ${datasetVersionId} AND e."projectionSlug" = ${projectionSlug} AND e."id" IN (${ids})`);
  return new Map(rows.map((row) => [row.id, row]));
}
export async function queryPhenomenaGraphPaths(client: PhenomenaPhase4RepositoryClient, input: unknown): Promise<PhenomenaGraphPathResult[]> {
  const request = parsePathRequest(input);
  if (request.fromNodeKey === request.toNodeKey) throw new PhenomenaGraphQueryError('QUERY_INVALID', 'Graph paths require distinct endpoints');
  await assertPublicVersion(client, request.datasetVersionId);
  const paths = await client.$queryRaw<PathRow[]>(Prisma.sql`
    WITH RECURSIVE walk ("nodeKey", "nodeKeys", "edgeIds", "depth") AS (
      SELECT ${request.fromNodeKey}, ARRAY[${request.fromNodeKey}]::text[], ARRAY[]::text[], 0
      UNION ALL
      SELECT e."targetNodeKey"::text, w."nodeKeys" || e."targetNodeKey"::text, w."edgeIds" || e."id"::text, w."depth" + 1
      FROM walk w JOIN "PhenomenaGraphEdge" e ON e."datasetVersionId" = ${request.datasetVersionId} AND e."projectionSlug" = ${request.projectionSlug} AND e."sourceNodeKey" = w."nodeKey"
      WHERE w."depth" < ${request.maxDepth} AND NOT (e."targetNodeKey" = ANY(w."nodeKeys"))
    )
    SELECT "nodeKeys", "edgeIds", "depth" FROM walk WHERE "nodeKey" = ${request.toNodeKey}
    ORDER BY "depth", array_to_string("nodeKeys", E'\\\\x1f') LIMIT ${request.maxPaths}`);
  const allNodeKeys = [...new Set(paths.flatMap((path) => path.nodeKeys))];
  const allEdgeIds = [...new Set(paths.flatMap((path) => path.edgeIds))];
  const nodeRows = await loadNodes(client, request.datasetVersionId, request.projectionSlug, allNodeKeys);
  const edgeRows = await loadEdgesByIds(client, request.datasetVersionId, request.projectionSlug, allEdgeIds);
  return paths.map((path) => ({
    depth: path.depth,
    nodes: path.nodeKeys.flatMap((key) => { const node = nodeRows.get(key); return node ? [mapNode(node)] : []; }),
    edges: path.edgeIds.flatMap((id) => { const edge = edgeRows.get(id); return edge ? [mapEdge(edge)] : []; }),
  }));
}
export async function explainPhenomenaGraphEdge(client: PhenomenaPhase4RepositoryClient, input: unknown): Promise<PhenomenaGraphEdgeResult | null> {
  const request: ParsedPhenomenaGraphExplainRequest = parseExplainRequest(input);
  await assertPublicVersion(client, request.datasetVersionId);
  const rows = await client.$queryRaw<GraphEdgeRow[]>(Prisma.sql`
    SELECT e."id", e."sourceNodeKey", e."targetNodeKey", e."relationType", e."weight", e."confidence", e."evidenceClass"::text AS "evidenceClass", e."explanation", e."provenance", e."validFrom", e."validTo"
    FROM "PhenomenaGraphEdge" e
    WHERE e."datasetVersionId" = ${request.datasetVersionId} AND e."projectionSlug" = ${request.projectionSlug}
      AND e."sourceNodeKey" = ${request.sourceNodeKey} AND e."targetNodeKey" = ${request.targetNodeKey} AND e."relationType" = ${request.relationType}
    LIMIT 1`);
  return rows[0] ? mapEdge(rows[0]) : null;
}
