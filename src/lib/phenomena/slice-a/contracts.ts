import { z } from 'zod';
import { queryRequestSchema, savedViewInputSchema, type PhenomenaFilterNode } from '../phase2/contracts';
export { filterAstSchema as pilotFilterSchema } from '../phase2/contracts';

export const SLICE_A_LIMITS = Object.freeze({
  maxMetadataText: 240,
  maxFileName: 160,
  maxPageSize: 5_000,
});

export function isPhenomenaSliceAEnabled(): boolean {
  return process.env.PHENOMENA_SLICE_A_ENABLED === 'true';
}

export const importMetadataSchema = z.object({
  slug: z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  name: z.string().min(1).max(SLICE_A_LIMITS.maxMetadataText),
  publisher: z.string().min(1).max(SLICE_A_LIMITS.maxMetadataText),
  description: z.string().max(2_000).optional(),
  canonicalUrl: z.url().max(2_048).optional(),
  licenseId: z.string().min(1).max(160),
  licenseUrl: z.url().max(2_048).optional(),
  attribution: z.string().max(1_000).optional(),
  sourceVersion: z.string().max(160).optional(),
  layerTitle: z.string().min(1).max(240),
});
export type PhenomenaSliceAImportMetadata = z.infer<typeof importMetadataSchema>;

export const pilotQuerySchema = queryRequestSchema.extend({ mode: z.literal('POINTS') });
export type PhenomenaPilotQuery = z.input<typeof pilotQuerySchema>;

export const pilotSavedViewSchema = savedViewInputSchema;
export type PhenomenaPilotSavedView = z.input<typeof pilotSavedViewSchema>;

export type PhenomenaPilotFilter = PhenomenaFilterNode;

export type SliceAErrorCode =
  | 'FEATURE_DISABLED'
  | 'AUTH_REQUIRED'
  | 'ADMIN_REQUIRED'
  | 'VALIDATION_FAILED'
  | 'FILE_REQUIRED'
  | 'FILE_TYPE_UNSUPPORTED'
  | 'QUERY_FAILED'
  | 'IMPORT_FAILED'
  | 'IMPORT_NOT_CANCELLABLE'
  | 'NOT_FOUND';

export class PhenomenaSliceAError extends Error {
  constructor(public readonly code: SliceAErrorCode, message: string) {
    super(message);
    this.name = 'PhenomenaSliceAError';
  }
}

export function assertSliceAEnabled(): void {
  if (!isPhenomenaSliceAEnabled()) throw new PhenomenaSliceAError('FEATURE_DISABLED', 'The phenomena pilot is not enabled');
}

export function assertCsvFile(file: File): void {
  if (file.size > 100 * 1024 * 1024) throw new PhenomenaSliceAError('VALIDATION_FAILED', 'The CSV exceeds the bounded source size');
  const acceptedTypes = new Set(['text/csv', 'application/csv', 'application/vnd.ms-excel', '']);
  if (!acceptedTypes.has(file.type.toLowerCase())) throw new PhenomenaSliceAError('FILE_TYPE_UNSUPPORTED', 'Only local CSV files are accepted');
  if (file.name.length > SLICE_A_LIMITS.maxFileName) throw new PhenomenaSliceAError('VALIDATION_FAILED', 'The file name is too long');
}
