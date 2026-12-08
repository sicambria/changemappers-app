import type { PhenomenaPilotFilter } from './contracts';

export const PILOT_DEFAULT_VIEWPORT = Object.freeze({ west: -180, south: -90, east: 180, north: 90 });

export type PilotFilterValues = {
  indicator: string;
  taxonomy: string;
  unit: string;
  min: string;
  max: string;
  missing: string;
  evidence: string;
  west: string;
  south: string;
  east: string;
  north: string;
  validFrom: string;
  validTo: string;
};

export type PilotFilterError = 'invalidNumber' | 'invalidRange' | 'invalidViewport' | 'invalidDate' | 'invalidDateRange';

export type PilotFilterBuildResult =
  | { filterAst: PhenomenaPilotFilter; error: null }
  | { filterAst: null; error: PilotFilterError };

export type HydratedPilotFilter = { values: PilotFilterValues; unsupported: boolean };

const stringKinds = ['indicator', 'taxonomy', 'unit', 'missingState', 'evidenceClass'] as const;
type StringKind = (typeof stringKinds)[number];
type Viewport = { west: number; south: number; east: number; north: number };
type HydrationState = { values: PilotFilterValues; viewport?: Viewport; unsupported: boolean };

function splitValues(value: string): string[] {
  return [...new Set(value.split(',').map((part) => part.trim()).filter(Boolean))];
}

function parseOptionalNumber(value: string): { value?: number; error?: 'invalidNumber' } {
  const trimmed = value.trim();
  if (!trimmed) return {};
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? { value: parsed } : { error: 'invalidNumber' };
}

function parseDateInput(value: string): { timestamp?: string; error?: 'invalidDate' } {
  const trimmed = value.trim();
  if (!trimmed) return {};
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) return { error: 'invalidDate' };
  const [year, month, day] = trimmed.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return { error: 'invalidDate' };
  return { timestamp: `${trimmed}T00:00:00.000Z` };
}

function dateInputFromTimestamp(value: unknown): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : '';
}

function isViewport(value: unknown): value is Viewport {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return ['west', 'south', 'east', 'north'].every((key) => typeof candidate[key] === 'number' && Number.isFinite(candidate[key]));
}

function sourceForStringKind(kind: StringKind, values: PilotFilterValues): string {
  if (kind === 'missingState') return values.missing;
  if (kind === 'evidenceClass') return values.evidence;
  return values[kind];
}

function stringLeaf(kind: StringKind, values: PilotFilterValues): PhenomenaPilotFilter | null {
  const selected = splitValues(sourceForStringKind(kind, values));
  return selected.length > 0 ? { kind, values: selected } as PhenomenaPilotFilter : null;
}

function parseViewport(values: PilotFilterValues): { viewport?: Viewport; error?: 'invalidViewport' } {
  const parts = [values.west, values.south, values.east, values.north].map(parseOptionalNumber);
  if (parts.some((part) => part.value === undefined || part.error)) return { error: 'invalidViewport' };
  const [west, south, east, north] = parts.map((part) => part.value) as [number, number, number, number];
  const bounds = [[west, -180, 180], [east, -180, 180], [south, -90, 90], [north, -90, 90]];
  const inBounds = bounds.every(([value, minimum, maximum]) => value >= minimum && value <= maximum) && west < east && south < north;
  return inBounds ? { viewport: { west, south, east, north } } : { error: 'invalidViewport' };
}

function parseValidTime(values: PilotFilterValues): { filter?: PhenomenaPilotFilter; error?: 'invalidDate' | 'invalidDateRange' } {
  const from = parseDateInput(values.validFrom);
  const to = parseDateInput(values.validTo);
  if (from.error || to.error) return { error: 'invalidDate' };
  const hasFrom = from.timestamp !== undefined;
  const hasTo = to.timestamp !== undefined;
  if (hasFrom !== hasTo) return { error: 'invalidDateRange' };
  return hasFrom && hasTo ? { filter: { kind: 'validTimeOverlap', from: from.timestamp as string, to: to.timestamp as string } } : {};
}

function numericLeaf(values: PilotFilterValues): { filter?: PhenomenaPilotFilter; error?: 'invalidNumber' | 'invalidRange' } {
  const minimum = parseOptionalNumber(values.min);
  const maximum = parseOptionalNumber(values.max);
  if (minimum.error || maximum.error) return { error: 'invalidNumber' };
  if (minimum.value !== undefined && maximum.value !== undefined && minimum.value > maximum.value) return { error: 'invalidRange' };
  if (minimum.value === undefined && maximum.value === undefined) return {};
  return { filter: { kind: 'numericRange', ...(minimum.value === undefined ? {} : { min: minimum.value }), ...(maximum.value === undefined ? {} : { max: maximum.value }) } };
}

export function buildPilotFilterAst(values: PilotFilterValues): PilotFilterBuildResult {
  const numeric = numericLeaf(values);
  if (numeric.error) return { filterAst: null, error: numeric.error };
  const viewport = parseViewport(values);
  if (viewport.error || !viewport.viewport) return { filterAst: null, error: 'invalidViewport' };
  const time = parseValidTime(values);
  if (time.error) return { filterAst: null, error: time.error };
  const children = [...stringKinds.map((kind) => stringLeaf(kind, values)).filter((child): child is PhenomenaPilotFilter => child !== null), ...(numeric.filter ? [numeric.filter] : []), { kind: 'viewport' as const, viewport: viewport.viewport }, ...(time.filter ? [time.filter] : [])];
  return { filterAst: children.length === 1 ? children[0] : { op: 'AND', children }, error: null };
}

function emptyPilotFilterValues(): PilotFilterValues {
  return {
    indicator: '', taxonomy: '', unit: '', min: '', max: '', missing: '', evidence: '',
    west: String(PILOT_DEFAULT_VIEWPORT.west), south: String(PILOT_DEFAULT_VIEWPORT.south), east: String(PILOT_DEFAULT_VIEWPORT.east), north: String(PILOT_DEFAULT_VIEWPORT.north),
    validFrom: '', validTo: '',
  };
}

function stringKey(kind: StringKind): 'indicator' | 'taxonomy' | 'unit' | 'missing' | 'evidence' {
  if (kind === 'missingState') return 'missing';
  if (kind === 'evidenceClass') return 'evidence';
  return kind;
}

function hydrateStringLeaf(candidate: Record<string, unknown>, kind: StringKind, state: HydrationState): void {
  const selected = Array.isArray(candidate.values) ? candidate.values.filter((value): value is string => typeof value === 'string') : [];
  state.values[stringKey(kind)] = selected.join(', ');
}

function hydrateNumericLeaf(candidate: Record<string, unknown>, state: HydrationState): void {
  if (typeof candidate.min === 'number') state.values.min = String(candidate.min);
  if (typeof candidate.max === 'number') state.values.max = String(candidate.max);
}

function hydrateViewportLeaf(candidate: Record<string, unknown>, state: HydrationState): void {
  if (isViewport(candidate.viewport)) state.viewport = candidate.viewport;
  else state.unsupported = true;
}

function hydrateValidTimeLeaf(candidate: Record<string, unknown>, state: HydrationState): void {
  state.values.validFrom = dateInputFromTimestamp(candidate.from);
  state.values.validTo = dateInputFromTimestamp(candidate.to);
  if (!state.values.validFrom || !state.values.validTo) state.unsupported = true;
}

type HydrationHandler = (candidate: Record<string, unknown>, state: HydrationState) => void;
const hydrationHandlers: Record<string, HydrationHandler> = {
  indicator: (candidate, state) => hydrateStringLeaf(candidate, 'indicator', state),
  taxonomy: (candidate, state) => hydrateStringLeaf(candidate, 'taxonomy', state),
  unit: (candidate, state) => hydrateStringLeaf(candidate, 'unit', state),
  missingState: (candidate, state) => hydrateStringLeaf(candidate, 'missingState', state),
  evidenceClass: (candidate, state) => hydrateStringLeaf(candidate, 'evidenceClass', state),
  numericRange: hydrateNumericLeaf,
  viewport: hydrateViewportLeaf,
  validTimeOverlap: hydrateValidTimeLeaf,
};

function hydrateLeaf(candidate: Record<string, unknown>, state: HydrationState): void {
  const kind = candidate.kind;
  if (typeof kind !== 'string') { state.unsupported = true; return; }
  const handler = hydrationHandlers[kind];
  if (!handler) { state.unsupported = true; return; }
  handler(candidate, state);
}

function visitHydrationNode(node: unknown, state: HydrationState): void {
  if (!node || typeof node !== 'object') { state.unsupported = true; return; }
  const candidate = node as Record<string, unknown>;
  if (typeof candidate.kind === 'string') { hydrateLeaf(candidate, state); return; }
  if (candidate.op === 'AND' && Array.isArray(candidate.children)) { candidate.children.forEach((child) => visitHydrationNode(child, state)); return; }
  state.unsupported = true;
}

export function hydratePilotFilterAst(filterAst: unknown, savedViewport?: unknown): HydratedPilotFilter {
  const state: HydrationState = { values: emptyPilotFilterValues(), unsupported: false };
  visitHydrationNode(filterAst, state);
  if (!state.viewport && isViewport(savedViewport)) state.viewport = savedViewport;
  if (state.viewport) {
    state.values.west = String(state.viewport.west); state.values.south = String(state.viewport.south); state.values.east = String(state.viewport.east); state.values.north = String(state.viewport.north);
  }
  return { values: state.values, unsupported: state.unsupported };
}
