import { Prisma, PhenomenaLayerRenderer } from '@/lib/prisma';
import {
  canonicalQueryHash,
  canonicalizeFilter,
  layerManifestSchema,
  parseQueryRequest,
  PHASE2_LIMITS,
  PhenomenaQueryError,
  queryRequestSchema,
  savedViewInputSchema,
  type PhenomenaLayerManifest,
  type PhenomenaQueryRequest,
  type PhenomenaSavedViewInput,
} from './contracts';
import { hashStable } from '../phase1/contracts';
import { compileGridFilterSql, compilePointWhere, publicPhenomenaGridPolicy } from './planner';

export type PhenomenaPhase2RepositoryClient = Pick<Prisma.TransactionClient, '$queryRaw' | 'phenomenaDatasetVersion' | 'phenomenaLayerDefinition' | 'phenomenaSavedView' | 'phenomenaObservation'>;

type QueryableLayer = {
  id: string;
  slug: string;
  renderer: PhenomenaLayerRenderer;
  publicationState: 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN';
  manifest: unknown;
  datasetVersion: { id: string; importStatus: string; publicationState: string; dataset: { classification: string; publisher: string; attribution: string | null } };
};

const layerSelect = {
  id: true,
  slug: true,
  renderer: true,
  publicationState: true,
  manifest: true,
  datasetVersion: { select: { id: true, importStatus: true, publicationState: true, dataset: { select: { classification: true, publisher: true, attribution: true } } } },
} as const;

function layerVersion(layer: QueryableLayer): string {
  return layer.id + ':' + hashStable(layer.manifest);
}

function parseLayerManifest(layer: QueryableLayer): PhenomenaLayerManifest {
  const parsed = layerManifestSchema.safeParse(layer.manifest);
  if (!parsed.success) throw new PhenomenaQueryError('LAYER_NOT_QUERYABLE', 'Layer manifest is invalid');
  return parsed.data;
}

async function requireQueryableLayer(client: PhenomenaPhase2RepositoryClient, datasetVersionId: string, layerSlug: string, renderer: PhenomenaLayerRenderer): Promise<{ layer: QueryableLayer; manifest: PhenomenaLayerManifest }> {
  const layer = await client.phenomenaLayerDefinition.findUnique({ where: { datasetVersionId_slug: { datasetVersionId, slug: layerSlug } }, select: layerSelect });
  if (layer?.publicationState !== 'PUBLISHED' || layer?.renderer !== renderer) throw new PhenomenaQueryError('LAYER_NOT_QUERYABLE', 'Published layer was not found for the requested renderer');
  if (layer.datasetVersion.importStatus !== 'SUCCEEDED' || layer.datasetVersion.publicationState !== 'PUBLISHED' || layer.datasetVersion.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new PhenomenaQueryError('VERSION_NOT_QUERYABLE', 'Dataset version is not queryable');
  return { layer, manifest: parseLayerManifest(layer) };
}

export interface CreatePhenomenaLayerDefinitionInput {
  datasetVersionId: string;
  manifest: unknown;
  publicationState?: 'DRAFT' | 'PUBLISHED';
}

export async function createPhenomenaLayerDefinition(client: PhenomenaPhase2RepositoryClient, input: CreatePhenomenaLayerDefinitionInput) {
  const manifest = layerManifestSchema.parse(input.manifest);
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: input.datasetVersionId }, select: { dataset: { select: { classification: true } } } });
  if (!version) throw new Error('Phenomena dataset version was not found');
  if (version.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new Error('Only public non-personal layers are enabled in Phase 2');
  return client.phenomenaLayerDefinition.create({
    data: {
      datasetVersionId: input.datasetVersionId,
      slug: manifest.slug,
      title: manifest.title,
      renderer: manifest.renderer,
      manifest: manifest as Prisma.InputJsonValue,
      publicationState: input.publicationState ?? 'DRAFT',
    },
  });
}

function boundedPointRows(rows: readonly PointRow[]): { rows: PointRow[]; truncated: boolean } {
  const accepted: PointRow[] = [];
  let bytes = 2;
  for (const row of rows) {
    const rowBytes = Buffer.byteLength(JSON.stringify(row), 'utf8') + (accepted.length === 0 ? 0 : 1);
    if (bytes + rowBytes > PHASE2_LIMITS.maxPointPayloadBytes) {
      if (accepted.length === 0) throw new PhenomenaQueryError('QUERY_LIMIT_EXCEEDED', 'First point row exceeds the payload budget');
      return { rows: accepted, truncated: true };
    }
    accepted.push(row);
    bytes += rowBytes;
  }
  return { rows: accepted, truncated: false };
}

const pointSelect = {
  id: true,
  latitude: true,
  longitude: true,
  indicator: true,
  taxonomyCode: true,
  value: true,
  unitCode: true,
  missingState: true,
  validFrom: true,
  validTo: true,
  recordedAt: true,
  evidenceClass: true,
  sourceRowLocator: true,
} as const;
type PointRow = { id: string; latitude: number | null; longitude: number | null; indicator: string; taxonomyCode: string | null; value: number | null; unitCode: string | null; missingState: string; validFrom: Date | null; validTo: Date | null; recordedAt: Date | null; evidenceClass: string; sourceRowLocator: string | null };

function queryInputWithMode(input: PhenomenaQueryRequest, mode: 'POINTS' | 'GRID'): Record<string, unknown> {
  return {
    datasetVersionId: input.datasetVersionId,
    layerSlug: input.layerSlug,
    mode,
    filterAst: input.filterAst,
    limit: input.limit,
    cursor: input.cursor,
    cellSize: input.cellSize,
    includeCount: input.includeCount,
  };
}

export async function queryPhenomenaPoints(client: PhenomenaPhase2RepositoryClient, input: PhenomenaQueryRequest) {
  const request = parseQueryRequest(queryInputWithMode(input, 'POINTS'));
  const { layer, manifest } = await requireQueryableLayer(client, request.datasetVersionId, request.layerSlug, PhenomenaLayerRenderer.POINTS);
  const where = compilePointWhere(request.datasetVersionId, request.filterAst, manifest);
  const rows = await client.phenomenaObservation.findMany({
    where,
    select: pointSelect,
    orderBy: { id: 'asc' },
    take: request.limit + 1,
    ...(request.cursor ? { cursor: { id: request.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > request.limit;
  const bounded = boundedPointRows(rows.slice(0, request.limit));
  const truncated = hasMore || bounded.truncated;
  const visibleLast = bounded.rows.at(-1);
  const count = request.includeCount ? await client.phenomenaObservation.count({ where }) : undefined;
  return { mode: 'POINTS' as const, rows: bounded.rows, truncated, nextCursor: truncated && visibleLast ? visibleLast.id : null, count, queryHash: canonicalQueryHash(request, layerVersion(layer)), datasetVersionId: request.datasetVersionId, layerSlug: request.layerSlug, sourceAttribution: manifest.attribution ?? layer.datasetVersion.dataset.attribution ?? layer.datasetVersion.dataset.publisher };
}

type GridQueryRow = { grid_x: number; grid_y: number; count: number | bigint; mean_value: number | null; min_value: number | null; max_value: number | null };

function directViewport(input: ReturnType<typeof parseQueryRequest>['filterAst']): { west: number; south: number; east: number; north: number } | undefined {
  if (!input) return undefined;
  if ('kind' in input) return input.kind === 'viewport' ? input.viewport : undefined;
  if ('children' in input) {
    const viewport = input.children.find((child) => 'kind' in child && child.kind === 'viewport');
    return viewport && 'kind' in viewport && viewport.kind === 'viewport' ? viewport.viewport : undefined;
  }
  return undefined;
}

function gridCellSize(manifest: PhenomenaLayerManifest, request: ReturnType<typeof parseQueryRequest>): number {
  const cellSize = request.cellSize ?? manifest.defaultCellSize ?? 4;
  const viewport = directViewport(request.filterAst);
  const columns = Math.ceil((viewport ? viewport.east - viewport.west : 360) / cellSize);
  const rows = Math.ceil((viewport ? viewport.north - viewport.south : 180) / cellSize);
  if (columns > 100 || rows > 100 || columns * rows > (manifest.maxGridCells ?? PHASE2_LIMITS.maxGridCells)) throw new PhenomenaQueryError('QUERY_LIMIT_EXCEEDED', 'Grid cell size exceeds the Phase 2 cell budget');
  return cellSize;
}

export async function queryPhenomenaGrid(client: PhenomenaPhase2RepositoryClient, input: PhenomenaQueryRequest) {
  const request = parseQueryRequest(queryInputWithMode(input, 'GRID'));
  const { layer, manifest } = await requireQueryableLayer(client, request.datasetVersionId, request.layerSlug, PhenomenaLayerRenderer.GRID);
  const cellSize = gridCellSize(manifest, request);
  const filter = compileGridFilterSql(request.filterAst, manifest);
  const policy = publicPhenomenaGridPolicy(request.datasetVersionId);
  const rows = await client.$queryRaw<GridQueryRow[]>(Prisma.sql`
    SELECT
      FLOOR((o."longitude" + 180) / ${cellSize})::int AS "grid_x",
      FLOOR((o."latitude" + 90) / ${cellSize})::int AS "grid_y",
      COUNT(*)::int AS "count",
      AVG(o."value")::double precision AS "mean_value",
      MIN(o."value")::double precision AS "min_value",
      MAX(o."value")::double precision AS "max_value"
    FROM "PhenomenaObservation" o
    INNER JOIN "PhenomenaDatasetVersion" v ON v."id" = o."datasetVersionId"
    INNER JOIN "PhenomenaDataset" d ON d."id" = v."datasetId"
    WHERE ${policy} AND o."latitude" IS NOT NULL AND o."longitude" IS NOT NULL AND ${filter}
    GROUP BY 1, 2
    ORDER BY 1, 2
    LIMIT ${Math.min(manifest.maxGridCells ?? PHASE2_LIMITS.maxGridCells, PHASE2_LIMITS.maxGridCells) + 1}
  `);
  const maxCells = Math.min(manifest.maxGridCells ?? PHASE2_LIMITS.maxGridCells, PHASE2_LIMITS.maxGridCells);
  const truncated = rows.length > maxCells;
  const cells = rows.slice(0, maxCells).map((row) => ({ gridX: Number(row.grid_x), gridY: Number(row.grid_y), count: Number(row.count), mean: row.mean_value === null ? null : Number(row.mean_value), min: row.min_value === null ? null : Number(row.min_value), max: row.max_value === null ? null : Number(row.max_value) }));
  return { mode: 'GRID' as const, cells, truncated, count: request.includeCount ? cells.reduce((sum, cell) => sum + cell.count, 0) : undefined, queryHash: canonicalQueryHash(request, layerVersion(layer)), datasetVersionId: request.datasetVersionId, layerSlug: request.layerSlug, cellSize, sourceAttribution: manifest.attribution ?? layer.datasetVersion.dataset.attribution ?? layer.datasetVersion.dataset.publisher };
}

export async function createPhenomenaSavedView(client: PhenomenaPhase2RepositoryClient, ownerId: string, input: PhenomenaSavedViewInput) {
  const parsed = savedViewInputSchema.parse(input);
  const filterAst = canonicalizeFilter(parsed.filterAst);
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: parsed.datasetVersionId }, select: { importStatus: true, publicationState: true, dataset: { select: { classification: true } } } });
  if (version?.importStatus !== 'SUCCEEDED' || version?.publicationState !== 'PUBLISHED' || version?.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new PhenomenaQueryError('VERSION_NOT_QUERYABLE', 'Saved views require a published public dataset version');
  const layer = await client.phenomenaLayerDefinition.findUnique({ where: { datasetVersionId_slug: { datasetVersionId: parsed.datasetVersionId, slug: parsed.layerSlug } }, select: { publicationState: true } });
  if (layer?.publicationState !== 'PUBLISHED') throw new PhenomenaQueryError('LAYER_NOT_QUERYABLE', 'Saved views require a published layer');
  return client.phenomenaSavedView.create({ data: { ownerId, datasetVersionId: parsed.datasetVersionId, layerSlug: parsed.layerSlug, name: parsed.name, viewport: parsed.viewport as Prisma.InputJsonValue, filterAst: filterAst as Prisma.InputJsonValue, style: parsed.style as Prisma.InputJsonValue | undefined } });
}

export async function getPhenomenaSavedViewForOwner(client: PhenomenaPhase2RepositoryClient, ownerId: string, id: string) {
  return client.phenomenaSavedView.findFirst({
    where: { id, ownerId },
    select: { id: true, ownerId: true, datasetVersionId: true, layerSlug: true, name: true, viewport: true, filterAst: true, style: true, createdAt: true, updatedAt: true },
  });
}

export function assertPhase2QueryMode(input: unknown): PhenomenaQueryRequest {
  const parsed = queryRequestSchema.parse(input);
  if (parsed.mode !== 'POINTS' && parsed.mode !== 'GRID') throw new PhenomenaQueryError('FILTER_INVALID', 'Unsupported phenomena query mode');
  return parsed;
}
