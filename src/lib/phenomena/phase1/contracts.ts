import { createHash } from 'node:crypto';
import { z } from 'zod';

export const PHASE1_PARSER_VERSION = 'phenomena-phase1-v1';

export const PHASE1_LIMITS = Object.freeze({
  maxSourceBytes: 100 * 1024 * 1024,
  maxRows: 1_000_000,
  maxFields: 128,
  maxFieldNameLength: 128,
  maxValueTextLength: 4_096,
  maxQuarantineEntries: 1_000,
  maxBatchSize: 5_000,
});

export const PHENOMENA_ADAPTER_KINDS = ['CSV', 'GEOJSON', 'PARQUET'] as const;
export type PhenomenaAdapterKind = (typeof PHENOMENA_ADAPTER_KINDS)[number];

export const PHENOMENA_IMPORT_STATUSES = ['PENDING', 'VALIDATING', 'LOADING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const;
export type PhenomenaImportStatus = (typeof PHENOMENA_IMPORT_STATUSES)[number];

export const PHENOMENA_PUBLICATION_STATES = ['DRAFT', 'PUBLISHED', 'WITHDRAWN'] as const;
export type PhenomenaPublicationState = (typeof PHENOMENA_PUBLICATION_STATES)[number];

export const PHENOMENA_MISSING_STATES = ['COMPLETE', 'PARTIAL', 'MISSING', 'UNKNOWN', 'NOT_APPLICABLE', 'SUPPRESSED'] as const;
export type PhenomenaMissingState = (typeof PHENOMENA_MISSING_STATES)[number];

export const PHENOMENA_EVIDENCE_CLASSES = ['OBSERVED', 'MODELED', 'REPORTED', 'PROXY', 'COMMUNITY_ASSERTED', 'INFERRED'] as const;
export type PhenomenaEvidenceClass = (typeof PHENOMENA_EVIDENCE_CLASSES)[number];

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const hashPattern = /^[a-f0-9]{64}$/u;
const isoTimestampPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})$/u;

export const datasetManifestSchema = z.object({
  slug: z.string().min(1).max(96).regex(slugPattern),
  name: z.string().min(1).max(240),
  publisher: z.string().min(1).max(240),
  description: z.string().max(2_000).optional(),
  canonicalUrl: z.url().max(2_048).optional(),
  licenseId: z.string().min(1).max(160),
  licenseUrl: z.url().max(2_048).optional(),
  attribution: z.string().max(1_000).optional(),
  classification: z.literal('PUBLIC_NON_PERSONAL'),
});
export type DatasetManifest = z.infer<typeof datasetManifestSchema>;

export const fieldDefinitionSchema = z.object({
  name: z.string().min(1).max(PHASE1_LIMITS.maxFieldNameLength).regex(/^[A-Za-z]\w*$/u),
  label: z.string().max(240).optional(),
  logicalType: z.enum(['TEXT', 'DECIMAL', 'INTEGER', 'BOOLEAN', 'DATETIME', 'LATITUDE', 'LONGITUDE']),
  unitCode: z.string().max(64).optional(),
  nullMeaning: z.string().max(240).optional(),
  vocabulary: z.record(z.string(), z.string().max(240)).optional(),
  geometryRole: z.enum(['NONE', 'POINT']).default('NONE'),
  timeRole: z.enum(['NONE', 'VALID_FROM', 'VALID_TO', 'RECORDED_AT']).default('NONE'),
  sensitivity: z.enum(['PUBLIC', 'AGGREGATED', 'RESTRICTED']).default('PUBLIC'),
  ordinal: z.number().int().min(0).max(PHASE1_LIMITS.maxFields - 1),
});
export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;
export type FieldDefinitionInput = z.input<typeof fieldDefinitionSchema>;

export const evidenceLocatorSchema = z.object({
  observationId: z.string().min(1).max(128),
  locator: z.string().min(1).max(2_048),
  publisher: z.string().max(240).nullable().optional(),
  licenseId: z.string().max(160).nullable().optional(),
  attribution: z.string().max(1_000).nullable().optional(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/u).nullable().optional(),
  accessConstraint: z.string().max(240).nullable().optional(),
});
export type EvidenceLocator = z.infer<typeof evidenceLocatorSchema>;

const finiteCoordinate = (minimum: number, maximum: number) => z.number().min(minimum).max(maximum);

export const observationInputSchema = z.object({
  sourceRowKey: z.string().min(1).max(256),
  latitude: finiteCoordinate(-90, 90).nullable().optional(),
  longitude: finiteCoordinate(-180, 180).nullable().optional(),
  indicator: z.string().min(1).max(256),
  taxonomyCode: z.string().max(256).nullable().optional(),
  value: z.number().nullable().optional(),
  valueText: z.string().max(PHASE1_LIMITS.maxValueTextLength).nullable().optional(),
  unitCode: z.string().max(64).nullable().optional(),
  missingState: z.enum(PHENOMENA_MISSING_STATES).default('COMPLETE'),
  validFrom: z.string().nullable().optional(),
  validTo: z.string().nullable().optional(),
  recordedAt: z.string().nullable().optional(),
  evidenceClass: z.enum(PHENOMENA_EVIDENCE_CLASSES).default('OBSERVED'),
  sourceRowLocator: z.string().max(512).nullable().optional(),
});
export type ObservationInput = z.input<typeof observationInputSchema>;
export type NormalizedObservation = z.output<typeof observationInputSchema>;

export interface QuarantineEntry {
  row: number;
  code: 'INVALID_ROW' | 'INVALID_COORDINATE' | 'INVALID_TIMESTAMP' | 'INVALID_VALUE' | 'UNSUPPORTED_CLASSIFICATION' | 'DUPLICATE_ROW_KEY' | 'ROW_LIMIT_EXCEEDED' | 'FIELD_LIMIT_EXCEEDED';
}

export interface AdapterSummary {
  adapterKind: PhenomenaAdapterKind;
  parserVersion: string;
  sourceBytes: number;
  rowsSeen: number;
  rowsAccepted: number;
  rowsRejected: number;
  contentHash: string;
  quarantine: QuarantineEntry[];
}

interface TimestampParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  fraction: number;
  timezone: string;
}

function timestampParts(value: string, field: string): TimestampParts {
  const invalid = 'Invalid ' + field + ': expected an ISO-8601 timestamp with an explicit timezone';
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) throw new TypeError(invalid);
  const match = isoTimestampPattern.exec(value);
  if (!match) throw new TypeError(invalid);
  const [, year, month, day, hour, minute, second, fraction, timezone] = match;
  return { year: Number(year), month: Number(month), day: Number(day), hour: Number(hour), minute: Number(minute), second: Number(second), fraction: Number((fraction ?? '').padEnd(3, '0')), timezone };
}

function assertCalendarParts(parts: TimestampParts, field: string): void {
  const { year, month, day, hour, minute, second } = parts;
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) throw new TypeError('Invalid ' + field + ': timestamp component is out of range');
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > daysInMonth) throw new TypeError('Invalid ' + field + ': calendar date is out of range');
}

function offsetMinutes(parts: TimestampParts, field: string): number {
  if (parts.timezone === 'Z') return 0;
  const offset = /^([+-])(\d{2}):?(\d{2})$/u.exec(parts.timezone);
  if (!offset || Number(offset[2]) > 23 || Number(offset[3]) > 59) throw new TypeError('Invalid ' + field + ': timezone offset is out of range');
  const sign = offset[1] === '-' ? -1 : 1;
  return sign * (Number(offset[2]) * 60 + Number(offset[3]));
}

function assertRepresentable(value: string, parts: TimestampParts, offset: number, field: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new TypeError('Invalid ' + field + ': timestamp is not representable');
  const expected = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, parts.fraction);
  if (parsed.getTime() !== expected - offset * 60_000) throw new TypeError('Invalid ' + field + ': timestamp is not representable');
  return parsed;
}

export function canonicalTimestamp(value: string, field = 'timestamp'): string {
  const parts = timestampParts(value, field);
  assertCalendarParts(parts, field);
  return assertRepresentable(value, parts, offsetMinutes(parts, field), field).toISOString();
}

function normalizeOptionalTimestamp(value: string | null | undefined, field: string): string | null | undefined {
  if (value === undefined || value === null || value === '') return value === '' ? null : value;
  return canonicalTimestamp(value, field);
}

function parseObservation(input: ObservationInput, row: number): NormalizedObservation {
  const parsed = observationInputSchema.safeParse(input);
  if (!parsed.success) throw new TypeError('Invalid observation row ' + row + ': ' + (parsed.error.issues[0]?.message ?? 'invalid row'));
  return parsed.data;
}

function normalizeCoordinates(value: NormalizedObservation, row: number): { latitude: number | null; longitude: number | null } {
  const latitude = value.latitude ?? null;
  const longitude = value.longitude ?? null;
  if ((latitude === null) !== (longitude === null)) throw new TypeError('Invalid observation row ' + row + ': latitude and longitude must be supplied together');
  return { latitude, longitude };
}

function normalizeTimes(value: NormalizedObservation, row: number): { validFrom: string | null | undefined; validTo: string | null | undefined; recordedAt: string | null | undefined } {
  const validFrom = normalizeOptionalTimestamp(value.validFrom, 'row ' + row + '.validFrom');
  const validTo = normalizeOptionalTimestamp(value.validTo, 'row ' + row + '.validTo');
  const recordedAt = normalizeOptionalTimestamp(value.recordedAt, 'row ' + row + '.recordedAt');
  if (validFrom && validTo && validFrom >= validTo) throw new TypeError('Invalid observation row ' + row + ': validFrom must be before validTo');
  return { validFrom, validTo, recordedAt };
}

function validateObservationValues(value: NormalizedObservation, row: number): void {
  if (value.missingState === 'MISSING' || value.missingState === 'SUPPRESSED' || value.missingState === 'NOT_APPLICABLE') {
    if (value.value !== null && value.value !== undefined) throw new TypeError('Invalid observation row ' + row + ': missing observations cannot have a numeric value');
  } else if (value.value == null && value.valueText == null) {
    throw new TypeError('Invalid observation row ' + row + ': complete observations require a value');
  }
}

export function normalizeObservation(input: ObservationInput, row = 1): NormalizedObservation {
  const value = parseObservation(input, row);
  const { latitude, longitude } = normalizeCoordinates(value, row);
  const { validFrom, validTo, recordedAt } = normalizeTimes(value, row);
  validateObservationValues(value, row);
  return { ...value, latitude, longitude, validFrom, validTo, recordedAt };
}

export function hashBytes(source: Uint8Array): string {
  return createHash('sha256').update(source).digest('hex');
}

export function hashStable(value: unknown): string {
  return createHash('sha256').update(stableStringify(value), 'utf8').digest('hex');
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort((left, right) => left.localeCompare(right)).map((key) => JSON.stringify(key) + ':' + stableStringify(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function idempotencyKey(datasetVersionId: string, contentHash: string): string {
  if (!/^[A-Za-z0-9_-]{1,128}$/u.test(datasetVersionId)) throw new TypeError('datasetVersionId is invalid');
  if (!hashPattern.test(contentHash)) throw new TypeError('contentHash must be a lowercase SHA-256 digest');
  return datasetVersionId + ':' + contentHash;
}

const transitions: Record<PhenomenaImportStatus, readonly PhenomenaImportStatus[]> = {
  PENDING: ['VALIDATING', 'CANCELLED'],
  VALIDATING: ['LOADING', 'FAILED', 'CANCELLED'],
  LOADING: ['SUCCEEDED', 'FAILED', 'CANCELLED'],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};

export function assertImportTransition(from: PhenomenaImportStatus, to: PhenomenaImportStatus): void {
  if (!transitions[from]?.includes(to)) throw new Error('Invalid phenomena import transition: ' + from + ' -> ' + to);
}

export function assertPublishableVersion(status: PhenomenaImportStatus, publicationState: PhenomenaPublicationState): void {
  if (status !== 'SUCCEEDED') throw new Error('Only a successfully imported version can be published');
  if (publicationState === 'WITHDRAWN') throw new Error('A withdrawn version cannot be published');
}

export function validateSourceBudget(bytes: number, rows: number): void {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > PHASE1_LIMITS.maxSourceBytes) throw new RangeError('Source exceeds the ' + PHASE1_LIMITS.maxSourceBytes + '-byte Phase 1 limit');
  if (!Number.isSafeInteger(rows) || rows < 0 || rows > PHASE1_LIMITS.maxRows) throw new RangeError('Source exceeds the ' + PHASE1_LIMITS.maxRows + '-row Phase 1 limit');
}
