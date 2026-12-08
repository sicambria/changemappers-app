import { Prisma } from '@/lib/prisma';
import { hashStable } from '../phase1/contracts';
import { compileGridFilterSql } from '../phase2/planner';
import { layerManifestSchema } from '../phase2/contracts';
import {
  canonicalTemporalQueryHash,
  parseTemporalComparisonRequest,
  PHASE3_LIMITS,
  PhenomenaTemporalQueryError,
  type ParsedPhenomenaTemporalComparisonRequest,
} from './contracts';
import { assertTemporalSeriesSupported, publicTemporalPolicySql } from './planner';

export type PhenomenaPhase3RepositoryClient = Pick<Prisma.TransactionClient, '$queryRaw' | 'phenomenaLayerDefinition'>;

type QueryableTemporalLayer = {
  id: string;
  slug: string;
  publicationState: 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN';
  manifest: unknown;
  datasetVersion: { id: string; importStatus: string; publicationState: string; dataset: { classification: string; publisher: string; attribution: string | null } };
};

const layerSelect = {
  id: true,
  slug: true,
  publicationState: true,
  manifest: true,
  datasetVersion: { select: { id: true, importStatus: true, publicationState: true, dataset: { select: { classification: true, publisher: true, attribution: true } } } },
} as const;

type TemporalAggregateRow = {
  period_ordinal: number;
  period_id: string;
  dataset_version_id: string;
  indicator: string;
  taxonomy_code: string | null;
  unit_code: string;
  count: number | bigint;
  mean_value: number | null;
  min_value: number | null;
  max_value: number | null;
  delta_value: number | null;
};

function parseLayer(layer: QueryableTemporalLayer) {
  const manifest = layerManifestSchema.safeParse(layer.manifest);
  if (!manifest.success) throw new PhenomenaTemporalQueryError('LAYER_NOT_QUERYABLE', 'Temporal layer manifest is invalid');
  if (layer.publicationState !== 'PUBLISHED' || layer.datasetVersion.importStatus !== 'SUCCEEDED' || layer.datasetVersion.publicationState !== 'PUBLISHED' || layer.datasetVersion.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new PhenomenaTemporalQueryError('VERSION_NOT_QUERYABLE', 'Temporal comparisons require published public dataset versions and layers');
  return manifest.data;
}

async function requireLayers(client: PhenomenaPhase3RepositoryClient, request: ParsedPhenomenaTemporalComparisonRequest): Promise<{ layers: QueryableTemporalLayer[]; manifests: ReturnType<typeof layerManifestSchema.parse>[] }> {
  const layers: QueryableTemporalLayer[] = [];
  for (const period of request.periods) {
    const layer = await client.phenomenaLayerDefinition.findUnique({ where: { datasetVersionId_slug: { datasetVersionId: period.datasetVersionId, slug: period.layerSlug } }, select: layerSelect });
    if (!layer) throw new PhenomenaTemporalQueryError('LAYER_NOT_QUERYABLE', 'Temporal comparison layer was not found');
    layers.push(layer);
  }
  return { layers, manifests: layers.map(parseLayer) };
}

function sqlPeriods(request: ParsedPhenomenaTemporalComparisonRequest): Prisma.Sql {
  const values = request.periods.map((period, index) => Prisma.sql`(CAST(${index} AS INTEGER), ${period.id}, ${period.datasetVersionId}, ${period.layerSlug}, CAST(${new Date(period.from)} AS TIMESTAMP), CAST(${new Date(period.to)} AS TIMESTAMP))`);
  return Prisma.sql`VALUES ${Prisma.join(values)}`;
}

function sqlSeries(request: ParsedPhenomenaTemporalComparisonRequest): Prisma.Sql {
  const values = request.series.map((series) => Prisma.sql`(${series.indicator}, ${series.taxonomyCode}, ${series.unitCode})`);
  return Prisma.sql`VALUES ${Prisma.join(values)}`;
}

function rowPayloadBytes(rows: readonly TemporalAggregateRow[]): number {
  return Buffer.byteLength(JSON.stringify(rows), 'utf8');
}

function mapAggregateRows(rows: readonly TemporalAggregateRow[], includeDelta: boolean) {
  return rows.map((row) => ({
    periodOrdinal: Number(row.period_ordinal),
    periodId: row.period_id,
    datasetVersionId: row.dataset_version_id,
    indicator: row.indicator,
    taxonomyCode: row.taxonomy_code,
    unitCode: row.unit_code,
    count: Number(row.count),
    mean: row.mean_value === null ? null : Number(row.mean_value),
    min: row.min_value === null ? null : Number(row.min_value),
    max: row.max_value === null ? null : Number(row.max_value),
    delta: includeDelta && row.delta_value !== null ? Number(row.delta_value) : null,
  }));
}

function buildTemporalAggregateSql(request: ParsedPhenomenaTemporalComparisonRequest, filter: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    WITH periods (period_ordinal, period_id, dataset_version_id, layer_slug, period_from, period_to) AS (
      ${sqlPeriods(request)}
    ),
    series (indicator, taxonomy_code, unit_code) AS (
      ${sqlSeries(request)}
    ),
    aggregate_rows AS (
      SELECT
        p.period_ordinal,
        p.period_id,
        p.dataset_version_id,
        s.indicator,
        s.taxonomy_code,
        s.unit_code,
        COUNT(o."id")::int AS count,
        AVG(o."value")::double precision AS mean_value,
        MIN(o."value")::double precision AS min_value,
        MAX(o."value")::double precision AS max_value
      FROM periods p
      INNER JOIN "PhenomenaDatasetVersion" v ON v."id" = p.dataset_version_id
      INNER JOIN "PhenomenaDataset" d ON d."id" = v."datasetId"
      INNER JOIN "PhenomenaLayerDefinition" l ON l."datasetVersionId" = p.dataset_version_id AND l."slug" = p.layer_slug
      CROSS JOIN series s
      LEFT JOIN "PhenomenaObservation" o
        ON o."datasetVersionId" = p.dataset_version_id
        AND o."indicator" = s.indicator
        AND o."taxonomyCode" IS NOT DISTINCT FROM s.taxonomy_code
        AND o."unitCode" = s.unit_code
        AND (o."validFrom" IS NULL OR o."validFrom" < p.period_to)
        AND (o."validTo" IS NULL OR o."validTo" > p.period_from)
        AND ${filter}
      WHERE ${publicTemporalPolicySql()}
      GROUP BY p.period_ordinal, p.period_id, p.dataset_version_id, s.indicator, s.taxonomy_code, s.unit_code
      LIMIT ${PHASE3_LIMITS.maxRows + 1}
    ),
    baseline AS (
      SELECT indicator, taxonomy_code, unit_code, mean_value
      FROM aggregate_rows
      WHERE period_ordinal = 0
    )
    SELECT
      a.period_ordinal,
      a.period_id,
      a.dataset_version_id,
      a.indicator,
      a.taxonomy_code,
      a.unit_code,
      a.count,
      a.mean_value,
      a.min_value,
      a.max_value,
      CASE
        WHEN ${request.includeDelta} = FALSE OR b.mean_value IS NULL OR a.mean_value IS NULL THEN NULL
        ELSE a.mean_value - b.mean_value
      END AS delta_value
    FROM aggregate_rows a
    LEFT JOIN baseline b ON b.indicator = a.indicator AND b.taxonomy_code IS NOT DISTINCT FROM a.taxonomy_code AND b.unit_code = a.unit_code
    ORDER BY a.period_ordinal, a.indicator, a.taxonomy_code NULLS FIRST, a.unit_code
  `;
}

export async function queryPhenomenaTemporalComparison(client: PhenomenaPhase3RepositoryClient, input: unknown) {
  const request = parseTemporalComparisonRequest(input);
  const { layers, manifests } = await requireLayers(client, request);
  assertTemporalSeriesSupported(request.series, manifests);
  const filterParts = manifests.map((manifest) => compileGridFilterSql(request.filterAst, manifest));
  const filter = filterParts[0] ?? Prisma.sql`TRUE`;
  const rows = await client.$queryRaw<TemporalAggregateRow[]>(buildTemporalAggregateSql(request, filter));
  if (rows.length > PHASE3_LIMITS.maxRows || rowPayloadBytes(rows) > PHASE3_LIMITS.maxPayloadBytes) throw new PhenomenaTemporalQueryError('QUERY_LIMIT_EXCEEDED', 'Temporal comparison result exceeds the response budget');
  const layerVersions = layers.map((layer) => layer.id + ':' + hashStable(layer.manifest));
  const attribution = layers.map((layer, index) => ({
    periodId: request.periods[index]?.id ?? '',
    datasetVersionId: request.periods[index]?.datasetVersionId ?? '',
    layerSlug: request.periods[index]?.layerSlug ?? '',
    sourceAttribution: manifests[index]?.attribution ?? layer.datasetVersion.dataset.attribution ?? layer.datasetVersion.dataset.publisher,
  }));
  return {
    periods: request.periods,
    attribution,
    rows: mapAggregateRows(rows, request.includeDelta),
    queryHash: canonicalTemporalQueryHash(request, layerVersions),
  };
}
