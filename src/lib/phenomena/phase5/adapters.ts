import type { PhenomenaAdapterKind } from '@/lib/prisma';
import { createAdapter, type ByteSource } from '../phase1/adapters';
import { ingestBatchReader, type IngestResult } from '../phase1/ingest';
import type { PhenomenaTransactionalClient } from '../phase1/repository';
import { deferredProvider, PhenomenaSourceError, type PhenomenaSourceAdapter } from './contracts';

export interface LocalReplayInput {
  client: PhenomenaTransactionalClient;
  runId: string;
  datasetVersionId: string;
  adapterKind: Extract<PhenomenaAdapterKind, 'CSV' | 'GEOJSON'>;
  source: ByteSource;
}

export function assertProviderAvailable(adapterKind: PhenomenaSourceAdapter): never {
  if (adapterKind === 'LOCAL_REPLAY') throw new PhenomenaSourceError('INVALID_SOURCE', 'Local replay must be executed with a Phase 1 adapter kind');
  return deferredProvider(adapterKind);
}

export async function executeLocalReplay(input: LocalReplayInput): Promise<IngestResult> {
  const reader = createAdapter(input.adapterKind, input.source);
  return ingestBatchReader(input.client, input.runId, input.datasetVersionId, reader);
}
