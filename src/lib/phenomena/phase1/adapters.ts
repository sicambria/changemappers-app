import { createHash, type Hash } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import {
  AdapterSummary,
  PHASE1_LIMITS,
  PHASE1_PARSER_VERSION,
  PhenomenaAdapterKind,
  NormalizedObservation,
  QuarantineEntry,
  normalizeObservation,
  validateSourceBudget,
} from './contracts';

export type ByteSource = Uint8Array | string | AsyncIterable<Uint8Array | string>;

export interface AdapterCapabilities {
  streaming: boolean;
  localOnly: boolean;
  available: boolean;
  maxBytes: number;
}

export interface PhenomenaAdapter {
  readonly kind: PhenomenaAdapterKind;
  readonly capabilities: AdapterCapabilities;
}

function asBytes(chunk: Uint8Array | string): Uint8Array {
  return typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
}

async function* sourceChunks(source: ByteSource): AsyncGenerator<Uint8Array> {
  if (typeof source === 'string') {
    yield Buffer.from(source, 'utf8');
    return;
  }
  if (source instanceof Uint8Array) {
    yield source;
    return;
  }
  for await (const chunk of source) yield asBytes(chunk);
}

interface ReaderState {
  sourceBytes: number;
  rowsSeen: number;
  rowsAccepted: number;
  rowsRejected: number;
  quarantine: QuarantineEntry[];
}

function addQuarantine(state: ReaderState, row: number, code: QuarantineEntry['code']): void {
  state.rowsRejected += 1;
  if (state.quarantine.length < PHASE1_LIMITS.maxQuarantineEntries) state.quarantine.push({ row, code });
}

function errorCode(error: unknown): QuarantineEntry['code'] {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('coordinate')) return 'INVALID_COORDINATE';
  if (message.includes('timestamp') || message.includes('validFrom') || message.includes('validTo')) return 'INVALID_TIMESTAMP';
  if (message.includes('value')) return 'INVALID_VALUE';
  return 'INVALID_ROW';
}

class CsvRecordParser {
  private field = '';
  private fields: string[] = [];
  private inQuotes = false;
  private afterQuote = false;
  private skipLf = false;
  private recordLength = 0;

  private pushField(): void {
    this.fields.push(this.field);
    this.field = '';
  }

  private pushRecord(emit: (fields: string[]) => void): void {
    this.pushField();
    emit(this.fields);
    this.fields = [];
    this.recordLength = 0;
  }

  private handleAfterQuote(char: string, next: string | undefined, emit: (fields: string[]) => void): boolean {
    if (char === '"') {
      this.field += '"';
      this.inQuotes = true;
      this.afterQuote = false;
      return true;
    }
    if (char === ',') {
      this.inQuotes = false;
      this.afterQuote = false;
      this.pushField();
      return true;
    }
    if (char === String.fromCodePoint(10) || char === String.fromCodePoint(13)) {
      this.inQuotes = false;
      this.afterQuote = false;
      this.pushRecord(emit);
      return true;
    }
    throw new TypeError('CSV contains characters after a closing quote');
  }

  private handleQuoted(char: string): void {
    if (char === '"') this.afterQuote = true;
    else this.field += char;
  }

  private handlePlain(char: string, emit: (fields: string[]) => void): void {
    if (char === '"') {
      if (this.field.length !== 0) throw new TypeError('CSV quote must start a field');
      this.inQuotes = true;
    } else if (char === ',') {
      this.pushField();
    } else if (char === String.fromCodePoint(10) || char === String.fromCodePoint(13)) {
      this.pushRecord(emit);
    } else {
      this.field += char;
    }
  }

  private consumeLineBreak(char: string): void {
    if (char === String.fromCodePoint(13)) this.skipLf = true;
  }

  feed(text: string, emit: (fields: string[]) => void): void {
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (this.skipLf) {
        this.skipLf = false;
        if (char === String.fromCodePoint(10)) continue;
      }
      this.recordLength += 1;
      if (this.recordLength > 2 * 1024 * 1024) throw new RangeError('CSV row exceeds the bounded row size');
      if (this.afterQuote) {
        this.handleAfterQuote(char, text[index + 1], emit);
        this.consumeLineBreak(char);
      } else if (this.inQuotes) {
        this.handleQuoted(char);
      } else {
        this.handlePlain(char, emit);
        this.consumeLineBreak(char);
      }
    }
  }

  finish(emit: (fields: string[]) => void): void {
    if (this.inQuotes || this.afterQuote) throw new TypeError('CSV ends inside a quoted field');
    if (this.field.length > 0 || this.fields.length > 0) this.pushRecord(emit);
  }
}

function numberOrNull(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(value.trim())) throw new TypeError('value is not a decimal token');
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new TypeError('value is not finite');
  return parsed;
}

function upperOrDefault(value: string | undefined, fallback: string): string {
  const normalized = value?.trim().toUpperCase();
  return normalized || fallback;
}

type CsvValue = (name: string) => string | undefined;

function csvValues(fields: string[], columns: Map<string, number>): CsvValue {
  return (name: string) => fields[columns.get(name) ?? -1]?.trim();
}

function csvIdentity(get: CsvValue): { sourceRowKey: string; indicator: string } {
  const sourceRowKey = get('source_id');
  const indicator = get('indicator');
  if (!sourceRowKey || !indicator) throw new TypeError('source_id and indicator are required');
  return { sourceRowKey, indicator };
}

function assertCoordinateRange(latitude: number | null, longitude: number | null): void {
  if ((latitude !== null && (latitude < -90 || latitude > 90)) || (longitude !== null && (longitude < -180 || longitude > 180))) throw new TypeError('coordinate out of range');
}

function csvObservation(fields: string[], columns: Map<string, number>, row: number): NormalizedObservation {
  const get = csvValues(fields, columns);
  const { sourceRowKey, indicator } = csvIdentity(get);
  const valueText = get('value_text') || null;
  const latitude = numberOrNull(get('latitude'));
  const longitude = numberOrNull(get('longitude'));
  assertCoordinateRange(latitude, longitude);
  return normalizeObservation({
    sourceRowKey,
    latitude,
    longitude,
    indicator,
    taxonomyCode: get('taxonomy_code') || null,
    value: numberOrNull(get('value')),
    valueText,
    unitCode: get('unit_code') || null,
    missingState: upperOrDefault(get('missing_state'), 'COMPLETE') as NormalizedObservation['missingState'],
    validFrom: get('valid_from') || null,
    validTo: get('valid_to') || null,
    recordedAt: get('recorded_at') || null,
    evidenceClass: upperOrDefault(get('evidence_class'), 'OBSERVED') as NormalizedObservation['evidenceClass'],
    sourceRowLocator: get('source_row_locator') || null,
  }, row);
}

export class CsvBatchReader {
  readonly kind = 'CSV' as const;
  readonly capabilities: AdapterCapabilities = { streaming: true, localOnly: true, available: true, maxBytes: PHASE1_LIMITS.maxSourceBytes };
  private readonly source: ByteSource;
  private readonly state: ReaderState = { sourceBytes: 0, rowsSeen: 0, rowsAccepted: 0, rowsRejected: 0, quarantine: [] };
  private readonly hash: Hash = createHash('sha256');
  private complete = false;
  private consumed = false;
  private reading = false;
  private summaryValue: AdapterSummary | null = null;

  constructor(source: ByteSource) { this.source = source; }

  async *rows(): AsyncGenerator<NormalizedObservation> {
    if (this.reading) throw new Error('CSV reader cannot be consumed concurrently');
    if (this.consumed) throw new Error('CSV reader has already been consumed');
    this.consumed = true;
    this.reading = true;
    const decoder = new StringDecoder('utf8');
    const parser = new CsvRecordParser();
    let header: string[] | null = null;
    const seenKeys = new Set<string>();
    const pending: NormalizedObservation[] = [];
    const emit = (fields: string[]) => {
      if (header === null) {
        header = fields.map((value) => value.trim().toLowerCase());
        if (header.length > PHASE1_LIMITS.maxFields) throw new TypeError('CSV header exceeds the bounded field limit');
        if (new Set(header).size !== header.length || header.some((name) => name.length === 0)) throw new TypeError('CSV header contains duplicate or empty field names');
        const required = ['source_id', 'indicator'];
        if (required.some((name) => !header?.includes(name))) throw new TypeError('CSV header requires source_id and indicator columns');
        return;
      }
      this.state.rowsSeen += 1;
      if (fields.length !== header.length) {
        addQuarantine(this.state, this.state.rowsSeen, 'INVALID_ROW');
        return;
      }
      if (this.state.rowsSeen > PHASE1_LIMITS.maxRows) {
        addQuarantine(this.state, this.state.rowsSeen, 'ROW_LIMIT_EXCEEDED');
        return;
      }
      const columns = new Map(header.map((name, index) => [name, index]));
      try {
        const observation = csvObservation(fields, columns, this.state.rowsSeen);
        if (seenKeys.has(observation.sourceRowKey)) {
          addQuarantine(this.state, this.state.rowsSeen, 'DUPLICATE_ROW_KEY');
          return;
        }
        seenKeys.add(observation.sourceRowKey);
        pending.push(observation);
        this.state.rowsAccepted += 1;
      } catch (error) {
        addQuarantine(this.state, this.state.rowsSeen, errorCode(error));
      }
    };
    try {
      for await (const chunk of sourceChunks(this.source)) {
        this.state.sourceBytes += chunk.byteLength;
        if (this.state.sourceBytes > this.capabilities.maxBytes) throw new RangeError('CSV source exceeds the bounded byte limit');
        this.hash.update(chunk);
        parser.feed(decoder.write(chunk), emit);
        while (pending.length > 0) yield pending.shift() as NormalizedObservation;
      }
      parser.feed(decoder.end(), emit);
      parser.finish(emit);
      while (pending.length > 0) yield pending.shift() as NormalizedObservation;
      if (!header) throw new TypeError('CSV source is empty');
      validateSourceBudget(this.state.sourceBytes, this.state.rowsSeen);
      this.summaryValue = { adapterKind: this.kind, parserVersion: PHASE1_PARSER_VERSION, sourceBytes: this.state.sourceBytes, rowsSeen: this.state.rowsSeen, rowsAccepted: this.state.rowsAccepted, rowsRejected: this.state.rowsRejected, contentHash: this.hash.digest('hex'), quarantine: [...this.state.quarantine] };
      this.complete = true;
    } finally {
      this.reading = false;
    }
  }

  get summary(): AdapterSummary {
    if (!this.summaryValue) throw new Error('CSV summary is available after rows() is consumed');
    return this.summaryValue;
  }
}

function objectValue(properties: Record<string, unknown>, name: string): string | undefined {
  const value = properties[name];
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  throw new TypeError('property is not a scalar');
}

async function readGeoJsonChunks(source: ByteSource, maxBytes: number): Promise<{ chunks: Buffer[]; bytes: number }> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of sourceChunks(source)) {
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw new RangeError('GeoJSON source exceeds the bounded byte limit');
    chunks.push(Buffer.from(chunk));
  }
  return { chunks, bytes };
}

function parseGeoJsonDocument(chunks: Buffer[]): { features: unknown[] } {
  let document: unknown;
  try { document = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new TypeError('GeoJSON source is not valid JSON'); }
  if (!document || typeof document !== 'object' || (document as { type?: unknown }).type !== 'FeatureCollection' || !Array.isArray((document as { features?: unknown }).features)) throw new TypeError('GeoJSON source must be a FeatureCollection');
  return document as { features: unknown[] };
}

type GeoJsonFeature = { id?: unknown; geometry?: unknown; properties?: unknown };

type GeoJsonProperties = Record<string, unknown>;

function asGeoJsonFeature(feature: unknown): GeoJsonFeature {
  if (!feature || typeof feature !== 'object') throw new TypeError('feature is not an object');
  return feature as GeoJsonFeature;
}

function geoJsonCoordinates(value: GeoJsonFeature): { latitude: number; longitude: number } {
  const geometry = value.geometry as { type?: unknown; coordinates?: unknown } | null;
  if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2) throw new TypeError('feature geometry must be a Point');
  const [longitude, latitude] = geometry.coordinates;
  if (typeof longitude !== 'number' || typeof latitude !== 'number') throw new TypeError('coordinate is not numeric');
  return { latitude, longitude };
}

function geoJsonProperties(value: GeoJsonFeature): GeoJsonProperties {
  const properties = value.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) throw new TypeError('feature properties are required');
  return properties as GeoJsonProperties;
}

function geoJsonIdentity(value: GeoJsonFeature, props: GeoJsonProperties): { sourceRowKey: string; indicator: string } {
  const sourceRowKey = value.id === undefined ? objectValue(props, 'source_id') : objectValue({ id: value.id }, 'id');
  const indicator = objectValue(props, 'indicator');
  if (!sourceRowKey || !indicator) throw new TypeError('source_id and indicator are required');
  return { sourceRowKey, indicator };
}

function parseGeoJsonFeature(feature: unknown, row: number): NormalizedObservation {
  const value = asGeoJsonFeature(feature);
  const { latitude, longitude } = geoJsonCoordinates(value);
  const props = geoJsonProperties(value);
  const { sourceRowKey, indicator } = geoJsonIdentity(value, props);
  return normalizeObservation({
    sourceRowKey,
    latitude,
    longitude,
    indicator,
    taxonomyCode: objectValue(props, 'taxonomy_code') ?? null,
    value: numberOrNull(objectValue(props, 'value')),
    valueText: objectValue(props, 'value_text') ?? null,
    unitCode: objectValue(props, 'unit_code') ?? null,
    missingState: upperOrDefault(objectValue(props, 'missing_state'), 'COMPLETE') as NormalizedObservation['missingState'],
    validFrom: objectValue(props, 'valid_from') ?? null,
    validTo: objectValue(props, 'valid_to') ?? null,
    recordedAt: objectValue(props, 'recorded_at') ?? null,
    evidenceClass: upperOrDefault(objectValue(props, 'evidence_class'), 'OBSERVED') as NormalizedObservation['evidenceClass'],
    sourceRowLocator: objectValue(props, 'source_row_locator') ?? null,
  }, row);
}

function collectGeoJsonRecords(features: unknown[]): { state: ReaderState; records: NormalizedObservation[] } {
  const state: ReaderState = { sourceBytes: 0, rowsSeen: 0, rowsAccepted: 0, rowsRejected: 0, quarantine: [] };
  const records: NormalizedObservation[] = [];
  const seenKeys = new Set<string>();
  const accept = (feature: unknown, index: number) => {
    state.rowsSeen += 1;
    try {
      const observation = parseGeoJsonFeature(feature, index + 1);
      if (seenKeys.has(observation.sourceRowKey)) {
        addQuarantine(state, index + 1, 'DUPLICATE_ROW_KEY');
        return;
      }
      seenKeys.add(observation.sourceRowKey);
      records.push(observation);
      state.rowsAccepted += 1;
    } catch (error) {
      addQuarantine(state, index + 1, errorCode(error));
    }
  };
  features.forEach(accept);
  return { state, records };
}

function hashChunks(chunks: Buffer[]): string {
  const hash = createHash('sha256');
  for (const chunk of chunks) hash.update(chunk);
  return hash.digest('hex');
}

export class GeoJsonBatchReader {
  readonly kind = 'GEOJSON' as const;
  readonly capabilities: AdapterCapabilities = { streaming: false, localOnly: true, available: true, maxBytes: 50 * 1024 * 1024 };
  private readonly source: ByteSource;
  private summaryValue: AdapterSummary | null = null;
  private records: NormalizedObservation[] | null = null;
  private consumed = false;

  constructor(source: ByteSource) { this.source = source; }

  private async load(): Promise<void> {
    if (this.records) return;
    const { chunks, bytes } = await readGeoJsonChunks(this.source, this.capabilities.maxBytes);
    const { features } = parseGeoJsonDocument(chunks);
    if (features.length > PHASE1_LIMITS.maxRows) throw new RangeError('GeoJSON source exceeds the bounded row limit');
    const { state, records } = collectGeoJsonRecords(features);
    state.sourceBytes = bytes;
    validateSourceBudget(state.sourceBytes, state.rowsSeen);
    this.records = records;
    this.summaryValue = { adapterKind: this.kind, parserVersion: PHASE1_PARSER_VERSION, sourceBytes: state.sourceBytes, rowsSeen: state.rowsSeen, rowsAccepted: state.rowsAccepted, rowsRejected: state.rowsRejected, contentHash: hashChunks(chunks), quarantine: [...state.quarantine] };
  }

  async *rows(): AsyncGenerator<NormalizedObservation> {
    if (this.consumed) throw new Error('GeoJSON reader has already been consumed');
    this.consumed = true;
    await this.load();
    for (const record of this.records ?? []) yield record;
  }

  get summary(): AdapterSummary {
    if (!this.summaryValue) throw new Error('GeoJSON summary is available after rows() is consumed');
    return this.summaryValue;
  }
}

export class ParquetAdapterUnavailableError extends Error {
  readonly code = 'ADAPTER_UNAVAILABLE' as const;
  constructor() { super('Parquet ingestion requires the approved columnar worker; no fallback parser is enabled'); }
}

export const parquetAdapter: PhenomenaAdapter = {
  kind: 'PARQUET',
  capabilities: { streaming: true, localOnly: true, available: false, maxBytes: PHASE1_LIMITS.maxSourceBytes },
};

export function createAdapter(kind: PhenomenaAdapterKind, source: ByteSource): CsvBatchReader | GeoJsonBatchReader {
  if (kind === 'CSV') return new CsvBatchReader(source);
  if (kind === 'GEOJSON') return new GeoJsonBatchReader(source);
  throw new ParquetAdapterUnavailableError();
}
