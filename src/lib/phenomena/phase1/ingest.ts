import { PhenomenaAdapterKind } from '@/lib/prisma';
import { AdapterSummary, NormalizedObservation, PHASE1_LIMITS } from './contracts';
import { CsvBatchReader, GeoJsonBatchReader } from './adapters';
import { finishImportRun, PhenomenaTransactionalClient, transitionImportRun, writeObservationBatch } from './repository';

type BatchReader = CsvBatchReader | GeoJsonBatchReader;

function failureCode(error: unknown): string {
  if (error instanceof Error && error.name === 'RangeError') return 'SOURCE_LIMIT_EXCEEDED';
  if (error instanceof Error && error.message.includes('CSV')) return 'CSV_VALIDATION_FAILED';
  if (error instanceof Error && error.message.includes('GeoJSON')) return 'GEOJSON_VALIDATION_FAILED';
  return 'IMPORT_FAILED';
}

function fallbackSummary(reader: BatchReader): AdapterSummary {
  try { return reader.summary; } catch { return { adapterKind: reader.kind as PhenomenaAdapterKind, parserVersion: 'unknown', sourceBytes: 0, rowsSeen: 0, rowsAccepted: 0, rowsRejected: 0, contentHash: '0'.repeat(64), quarantine: [] }; }
}

export interface IngestResult {
  runId: string;
  rowsAccepted: number;
  rowsRejected: number;
  contentHash: string;
}

export async function ingestBatchReader(client: PhenomenaTransactionalClient, runId: string, datasetVersionId: string, reader: BatchReader): Promise<IngestResult> {
  await transitionImportRun(client, runId, 'VALIDATING');
  await transitionImportRun(client, runId, 'LOADING');
  let batch: NormalizedObservation[] = [];
  try {
    for await (const observation of reader.rows()) {
      batch.push(observation);
      if (batch.length >= PHASE1_LIMITS.maxBatchSize) {
        await writeObservationBatch(client, runId, datasetVersionId, batch);
        batch = [];
      }
    }
    if (batch.length > 0) await writeObservationBatch(client, runId, datasetVersionId, batch);
    const summary = reader.summary;
    await finishImportRun(client, runId, summary, 'SUCCEEDED');
    return { runId, rowsAccepted: summary.rowsAccepted, rowsRejected: summary.rowsRejected, contentHash: summary.contentHash };
  } catch (error) {
    const summary = fallbackSummary(reader);
    const current = await client.phenomenaImportRun.findUnique({ where: { id: runId }, select: { status: true } });
    if (current?.status === 'CANCELLED') throw error;
    await finishImportRun(client, runId, summary, 'FAILED', failureCode(error));
    throw error;
  }
}
