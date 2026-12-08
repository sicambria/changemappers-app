import { compileGridFilterSql } from '../phase2/planner';
import { PhenomenaTemporalQueryError, type PhenomenaTemporalSeries } from './contracts';
import type { PhenomenaFilterNode, PhenomenaLayerManifest } from '../phase2/contracts';
import { Prisma } from '@/lib/prisma';

export function assertTemporalSeriesSupported(series: readonly PhenomenaTemporalSeries[], manifests: readonly PhenomenaLayerManifest[]): void {
  for (const manifest of manifests) {
    if (!manifest.allowedIndicators || manifest.allowedIndicators.length === 0) continue;
    if (series.some((item) => !manifest.allowedIndicators?.includes(item.indicator))) throw new PhenomenaTemporalQueryError('FILTER_UNSUPPORTED', 'Temporal series requests an indicator outside the layer manifest');
  }
}

export function compileTemporalFilterSql(filter: PhenomenaFilterNode | undefined, manifests: readonly PhenomenaLayerManifest[]): Prisma.Sql {
  if (manifests.length === 0) return Prisma.sql`TRUE`;
  return compileGridFilterSql(filter, manifests[0]);
}

export function publicTemporalPolicySql(): Prisma.Sql {
  return Prisma.sql`v."importStatus" = 'SUCCEEDED' AND v."publicationState" = 'PUBLISHED' AND d."classification" = 'PUBLIC_NON_PERSONAL' AND l."publicationState" = 'PUBLISHED'`;
}
