import { hashStable, canonicalTimestamp, stableStringify } from '../phase1/contracts';
import { canonicalizeFilter, filterComplexity, PHASE2_LIMITS, type PhenomenaFilterNode } from '../phase2/contracts';
import { z } from 'zod';

export const PHASE3_LIMITS = Object.freeze({
  maxPeriods: 4,
  maxSeries: 64,
  maxRows: 5_000,
  maxPayloadBytes: PHASE2_LIMITS.maxPointPayloadBytes,
  maxWindowDays: 3_660,
});

const boundedText = z.string().min(1).max(PHASE2_LIMITS.maxScalarLength).refine((value) => new TextEncoder().encode(value).byteLength <= PHASE2_LIMITS.maxScalarLength, 'Text exceeds the byte budget');
const layerSlug = z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const timestamp = (field: string) => z.string().max(64).transform((value) => canonicalTimestamp(value, field));

const periodSchema = z.object({
  id: boundedText,
  datasetVersionId: boundedText,
  layerSlug,
  from: timestamp('period.from'),
  to: timestamp('period.to'),
});

const seriesSchema = z.object({
  indicator: boundedText,
  taxonomyCode: boundedText.nullable().default(null),
  unitCode: boundedText,
});

export const temporalComparisonRequestSchema = z.object({
  periods: z.array(periodSchema).min(1).max(PHASE3_LIMITS.maxPeriods),
  series: z.array(seriesSchema).min(1).max(PHASE3_LIMITS.maxSeries),
  filterAst: z.unknown().optional(),
  includeDelta: z.boolean().default(false),
});

export type PhenomenaTemporalPeriod = z.output<typeof periodSchema>;
export type PhenomenaTemporalSeries = z.output<typeof seriesSchema>;
export type PhenomenaTemporalComparisonRequest = z.input<typeof temporalComparisonRequestSchema>;
export type ParsedPhenomenaTemporalComparisonRequest = Omit<z.output<typeof temporalComparisonRequestSchema>, 'filterAst'> & { filterAst?: PhenomenaFilterNode };

export class PhenomenaTemporalQueryError extends Error {
  constructor(public readonly code: 'TEMPORAL_INVALID' | 'QUERY_LIMIT_EXCEEDED' | 'VERSION_NOT_QUERYABLE' | 'LAYER_NOT_QUERYABLE' | 'FILTER_UNSUPPORTED', message: string) {
    super(message);
    this.name = 'PhenomenaTemporalQueryError';
  }
}

function seriesKey(series: PhenomenaTemporalSeries): string {
  return stableStringify([series.indicator, series.taxonomyCode, series.unitCode]);
}

function assertPeriodBudget(periods: readonly PhenomenaTemporalPeriod[]): void {
  const ids = new Set<string>();
  let previousTo: string | undefined;
  for (const period of periods) {
    if (ids.has(period.id)) throw new PhenomenaTemporalQueryError('TEMPORAL_INVALID', 'Temporal period identifiers must be unique');
    ids.add(period.id);
    if (period.from >= period.to) throw new PhenomenaTemporalQueryError('TEMPORAL_INVALID', 'Temporal periods require from before to');
    if (previousTo !== undefined && period.from < previousTo) throw new PhenomenaTemporalQueryError('TEMPORAL_INVALID', 'Temporal periods must be ordered and non-overlapping');
    if (Date.parse(period.to) - Date.parse(period.from) > PHASE3_LIMITS.maxWindowDays * 86_400_000) throw new PhenomenaTemporalQueryError('QUERY_LIMIT_EXCEEDED', 'Temporal period exceeds the maximum window budget');
    previousTo = period.to;
  }
}

function assertSeriesBudget(series: readonly PhenomenaTemporalSeries[]): PhenomenaTemporalSeries[] {
  const seen = new Set<string>();
  const unitsByIdentity = new Map<string, string>();
  const canonical = [...series].sort((left, right) => seriesKey(left).localeCompare(seriesKey(right)));
  for (const item of canonical) {
    const key = seriesKey(item);
    if (seen.has(key)) throw new PhenomenaTemporalQueryError('TEMPORAL_INVALID', 'Temporal series keys must be unique');
    const identity = stableStringify([item.indicator, item.taxonomyCode]);
    const previousUnit = unitsByIdentity.get(identity);
    if (previousUnit !== undefined && previousUnit !== item.unitCode) throw new PhenomenaTemporalQueryError('TEMPORAL_INVALID', 'Temporal comparisons cannot mix units for the same indicator and taxonomy');
    unitsByIdentity.set(identity, item.unitCode);
    seen.add(key);
  }
  return canonical;
}

export function parseTemporalComparisonRequest(input: unknown): ParsedPhenomenaTemporalComparisonRequest {
  const parsed = temporalComparisonRequestSchema.parse(input);
  assertPeriodBudget(parsed.periods);
  const series = assertSeriesBudget(parsed.series);
  const filterAst = parsed.filterAst === undefined ? undefined : canonicalizeFilter(parsed.filterAst);
  if (filterAst) {
    const complexity = filterComplexity(filterAst);
    if (complexity.leaves > PHASE2_LIMITS.maxLeaves || complexity.depth > PHASE2_LIMITS.maxDepth || complexity.maxOrBranches > PHASE2_LIMITS.maxOrBranches) throw new PhenomenaTemporalQueryError('QUERY_LIMIT_EXCEEDED', 'Temporal filter exceeds the Phase 2 AST budget');
  }
  return { ...parsed, periods: parsed.periods, series, filterAst };
}

export function canonicalTemporalQueryHash(request: ParsedPhenomenaTemporalComparisonRequest, layerVersions: readonly string[]): string {
  return hashStable({
    periods: request.periods,
    series: request.series,
    filterAst: request.filterAst ?? null,
    includeDelta: request.includeDelta,
    layerVersions,
    audience: 'PUBLIC_NON_PERSONAL',
  });
}
