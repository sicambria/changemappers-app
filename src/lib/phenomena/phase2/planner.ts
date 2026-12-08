import { Prisma } from '@/lib/prisma';
import { assertFilterBudget, canonicalizeFilter, PhenomenaQueryError, type PhenomenaFilterNode, type PhenomenaLayerManifest } from './contracts';

export const publicPhenomenaVersionPolicy = (datasetVersionId: string): Prisma.PhenomenaObservationWhereInput => ({
  datasetVersionId,
  datasetVersion: {
    importStatus: 'SUCCEEDED',
    publicationState: 'PUBLISHED',
    dataset: { classification: 'PUBLIC_NON_PERSONAL' },
  },
});

function assertAllowedIndicators(node: PhenomenaFilterNode, allowedIndicators?: readonly string[]): void {
  if (!allowedIndicators || allowedIndicators.length === 0) return;
  if ('kind' in node) {
    if (node.kind === 'indicator' && node.values.some((value) => !allowedIndicators.includes(value))) throw new PhenomenaQueryError('FILTER_UNSUPPORTED', 'Filter requests an indicator outside the layer manifest');
    return;
  }
  if ('children' in node) {
    node.children.forEach((child) => assertAllowedIndicators(child, allowedIndicators));
  } else {
    assertAllowedIndicators(node.child, allowedIndicators);
  }
}

function assertSupportedCapabilities(node: PhenomenaFilterNode, manifest?: PhenomenaLayerManifest): void {
  if (!manifest) return;
  if ('kind' in node) {
    if (!manifest.capabilities.includes(node.kind)) throw new PhenomenaQueryError('FILTER_UNSUPPORTED', 'Filter capability is not enabled by the layer manifest');
    return;
  }
  if ('children' in node) node.children.forEach((child) => assertSupportedCapabilities(child, manifest));
  else assertSupportedCapabilities(node.child, manifest);
}

function compileLeafWhere(node: Extract<PhenomenaFilterNode, { kind: string }>): Prisma.PhenomenaObservationWhereInput {
  if (node.kind === 'indicator') return { indicator: { in: node.values } };
  if (node.kind === 'unit') return { unitCode: { in: node.values } };
  if (node.kind === 'taxonomy') return { taxonomyCode: { in: node.values } };
  if (node.kind === 'numericRange') return { value: { ...(node.min === undefined ? {} : { gte: node.min }), ...(node.max === undefined ? {} : { lte: node.max }) } };
  if (node.kind === 'missingState') return { missingState: { in: node.values } };
  if (node.kind === 'evidenceClass') return { evidenceClass: { in: node.values } };
  if (node.kind === 'viewport') return {
    latitude: { gte: node.viewport.south, lte: node.viewport.north },
    longitude: { gte: node.viewport.west, lte: node.viewport.east },
  };
  return {
    AND: [
      { OR: [{ validFrom: null }, { validFrom: { lt: node.to } }] },
      { OR: [{ validTo: null }, { validTo: { gt: node.from } }] },
    ],
  };
}

function compileNodeWhere(node: PhenomenaFilterNode): Prisma.PhenomenaObservationWhereInput {
  if ('kind' in node) return compileLeafWhere(node);
  if ('children' in node) {
    const children = node.children.map(compileNodeWhere);
    return node.op === 'AND' ? { AND: children } : { OR: children };
  }
  return { NOT: compileNodeWhere(node.child) };
}

export function compilePointWhere(datasetVersionId: string, filter: unknown, manifest?: PhenomenaLayerManifest): Prisma.PhenomenaObservationWhereInput {
  const policy = publicPhenomenaVersionPolicy(datasetVersionId);
  if (filter === undefined || filter === null) return policy;
  const canonical = canonicalizeFilter(filter);
  assertFilterBudget(canonical);
  assertSupportedCapabilities(canonical, manifest);
  assertAllowedIndicators(canonical, manifest?.allowedIndicators);
  return { AND: [policy, compileNodeWhere(canonical)] };
}

const sqlColumn = {
  indicator: Prisma.sql`o."indicator"`,
  unit: Prisma.sql`o."unitCode"`,
  taxonomy: Prisma.sql`o."taxonomyCode"`,
  value: Prisma.sql`o."value"`,
  missingState: Prisma.sql`o."missingState"`,
  evidenceClass: Prisma.sql`o."evidenceClass"`,
  latitude: Prisma.sql`o."latitude"`,
  longitude: Prisma.sql`o."longitude"`,
  validFrom: Prisma.sql`o."validFrom"`,
  validTo: Prisma.sql`o."validTo"`,
} as const;

function sqlIn(column: Prisma.Sql, values: readonly string[]): Prisma.Sql {
  const parameters = values.map((value) => Prisma.sql`${value}`);
  return Prisma.sql`${column} IN (${Prisma.join(parameters)})`;
}

function compileLeafSql(node: Extract<PhenomenaFilterNode, { kind: string }>): Prisma.Sql {
  if (node.kind === 'indicator') return sqlIn(sqlColumn.indicator, node.values);
  if (node.kind === 'unit') return sqlIn(sqlColumn.unit, node.values);
  if (node.kind === 'taxonomy') return sqlIn(sqlColumn.taxonomy, node.values);
  if (node.kind === 'numericRange') {
    const predicates: Prisma.Sql[] = [];
    if (node.min !== undefined) predicates.push(Prisma.sql`${sqlColumn.value} >= ${node.min}`);
    if (node.max !== undefined) predicates.push(Prisma.sql`${sqlColumn.value} <= ${node.max}`);
    return predicates.length === 1 ? predicates[0] : Prisma.sql`(${Prisma.join(predicates, ' AND ')})`;
  }
  if (node.kind === 'missingState') return sqlIn(sqlColumn.missingState, node.values);
  if (node.kind === 'evidenceClass') return sqlIn(sqlColumn.evidenceClass, node.values);
  if (node.kind === 'viewport') return Prisma.sql`(${sqlColumn.latitude} BETWEEN ${node.viewport.south} AND ${node.viewport.north} AND ${sqlColumn.longitude} BETWEEN ${node.viewport.west} AND ${node.viewport.east})`;
  return Prisma.sql`(${sqlColumn.validFrom} IS NULL OR ${sqlColumn.validFrom} < ${node.to}) AND (${sqlColumn.validTo} IS NULL OR ${sqlColumn.validTo} > ${node.from})`;
}

function compileNodeSql(node: PhenomenaFilterNode): Prisma.Sql {
  if ('kind' in node) return compileLeafSql(node);
  if ('children' in node) {
    const fragments = node.children.map(compileNodeSql);
    const operator = node.op === 'AND' ? ' AND ' : ' OR ';
    return fragments.length === 1 ? fragments[0] : Prisma.sql`(${Prisma.join(fragments, operator)})`;
  }
  return Prisma.sql`NOT (${compileNodeSql(node.child)})`;
}

export function compileGridFilterSql(filter: unknown, manifest?: PhenomenaLayerManifest): Prisma.Sql {
  if (filter === undefined || filter === null) return Prisma.sql`TRUE`;
  const canonical = canonicalizeFilter(filter);
  assertFilterBudget(canonical);
  assertSupportedCapabilities(canonical, manifest);
  assertAllowedIndicators(canonical, manifest?.allowedIndicators);
  return compileNodeSql(canonical);
}

export function publicPhenomenaGridPolicy(datasetVersionId: string): Prisma.Sql {
  return Prisma.sql`o."datasetVersionId" = ${datasetVersionId} AND v."importStatus" = 'SUCCEEDED' AND v."publicationState" = 'PUBLISHED' AND d."classification" = 'PUBLIC_NON_PERSONAL'`;
}
