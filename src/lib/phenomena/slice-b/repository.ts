import { Prisma, PhenomenaCanvasTarget, PhenomenaShareAudience } from '@/lib/prisma';
import {
  assertPhenomenaCanvasEvidenceMatchesView,
  assertPhenomenaShareGrantActive,
  assertPhenomenaShareGrantMatchesView,
  canonicalPhenomenaCanvasEvidenceHash,
  canonicalPhenomenaShareGrantHash,
  parsePhenomenaCanvasEvidenceReference,
  parsePhenomenaGridResult,
  parsePhenomenaShareGrant,
  type PhenomenaGridResultV1,
  type PhenomenaShareGrantV1,
} from './contracts';
import {
  canvasEvidenceInputSchema,
  equalPhenomenaShareDigest,
  gridQueryInputSchema,
  hashPhenomenaShareToken,
  issuePhenomenaShareToken,
  normalizePhenomenaShareExpiry,
  phenomenaViewIdentity,
  shareGrantInputSchema,
  type PhenomenaSavedViewRecord,
} from './runtime';
import { queryPhenomenaGrid, type PhenomenaPhase2RepositoryClient } from '../phase2/repository';
import { hashStable } from '../phase1/contracts';

export type PhenomenaSliceBRepositoryClient = PhenomenaPhase2RepositoryClient & Pick<Prisma.TransactionClient, 'phenomenaShareGrant' | 'phenomenaCanvasEvidenceBinding'>;

export class PhenomenaSliceBRuntimeError extends Error {
  constructor(
    public readonly code: 'AUTH_REQUIRED' | 'NOT_FOUND' | 'FORBIDDEN' | 'SHARE_INVALID' | 'SHARE_EXPIRED' | 'SHARE_REVOKED' | 'IDENTITY_MISMATCH' | 'VERSION_NOT_QUERYABLE' | 'CANVAS_WRITE_FORBIDDEN' | 'REVOCATION_OVERFLOW',
    message: string,
  ) {
    super(message);
    this.name = 'PhenomenaSliceBRuntimeError';
  }
}

const viewSelect = {
  id: true,
  ownerId: true,
  datasetVersionId: true,
  layerSlug: true,
  name: true,
  viewport: true,
  filterAst: true,
  style: true,
  shareRevocationVersion: true,
  datasetVersion: { select: { importStatus: true, publicationState: true, dataset: { select: { classification: true } } } },
} as const;

type ViewRow = PhenomenaSavedViewRecord & {
  datasetVersion: { importStatus: string; publicationState: string; dataset: { classification: string } };
};

function asViewRecord(row: ViewRow): PhenomenaSavedViewRecord {
  return row;
}

async function getPublishedView(client: PhenomenaSliceBRepositoryClient, savedViewId: string): Promise<{ view: PhenomenaSavedViewRecord; identity: ReturnType<typeof phenomenaViewIdentity> }> {
  const row = await client.phenomenaSavedView.findUnique({ where: { id: savedViewId }, select: viewSelect });
  if (!row) throw new PhenomenaSliceBRuntimeError('NOT_FOUND', 'Saved view was not found');
  if (row.datasetVersion.importStatus !== 'SUCCEEDED' || row.datasetVersion.publicationState !== 'PUBLISHED' || row.datasetVersion.dataset.classification !== 'PUBLIC_NON_PERSONAL') {
    throw new PhenomenaSliceBRuntimeError('VERSION_NOT_QUERYABLE', 'Saved view dataset version is no longer published');
  }
  const layer = await client.phenomenaLayerDefinition.findUnique({ where: { datasetVersionId_slug: { datasetVersionId: row.datasetVersionId, slug: row.layerSlug } }, select: { publicationState: true } });
  if (layer?.publicationState !== 'PUBLISHED') throw new PhenomenaSliceBRuntimeError('VERSION_NOT_QUERYABLE', 'Saved view layer is no longer published');
  const view = asViewRecord(row);
  return { view, identity: phenomenaViewIdentity(view) };
}

type GrantRow = {
  id: string;
  savedViewId: string;
  ownerId: string;
  tokenDigest?: string;
  audience: PhenomenaShareAudience;
  expiresAt: Date;
  revocationVersion: number;
  revokedAt: Date | null;
  createdAt: Date;
};

function grantContract(grant: GrantRow, identity: ReturnType<typeof phenomenaViewIdentity>): PhenomenaShareGrantV1 {
  return parsePhenomenaShareGrant({
    version: 'phenomena-share-grant-v1',
    savedViewId: identity.savedViewId,
    datasetVersionId: identity.datasetVersionId,
    layerSlug: identity.layerSlug,
    viewHash: identity.viewHash,
    ownerScopeHash: hashStable({ ownerId: grant.ownerId, savedViewId: grant.savedViewId }),
    audience: grant.audience,
    expiresAt: grant.expiresAt.toISOString(),
    revocationVersion: grant.revocationVersion,
  });
}

function assertShareGrantLookup(grant: GrantRow | null, savedViewId: string, token: string): asserts grant is GrantRow {
  if (grant?.savedViewId !== savedViewId || !grant?.tokenDigest || !equalPhenomenaShareDigest(token, grant.tokenDigest)) {
    throw new PhenomenaSliceBRuntimeError('SHARE_INVALID', 'The share token is invalid');
  }
  if (grant.audience !== PhenomenaShareAudience.REGISTERED) {
    throw new PhenomenaSliceBRuntimeError('FORBIDDEN', 'This share is not available to another registered user');
  }
  if (grant.revokedAt) {
    throw new PhenomenaSliceBRuntimeError('SHARE_REVOKED', 'The share grant has been revoked');
  }
}

function assertShareGrantActive(grant: PhenomenaShareGrantV1, identity: ReturnType<typeof phenomenaViewIdentity>, revocationVersion: number) {
  try {
    assertPhenomenaShareGrantMatchesView(grant, identity);
    assertPhenomenaShareGrantActive(grant, new Date(), revocationVersion);
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('expired')) throw new PhenomenaSliceBRuntimeError('SHARE_EXPIRED', error.message);
    if (error instanceof Error && error.message.toLowerCase().includes('revoked')) throw new PhenomenaSliceBRuntimeError('SHARE_REVOKED', error.message);
    throw new PhenomenaSliceBRuntimeError('IDENTITY_MISMATCH', error instanceof Error ? error.message : 'Share identity mismatch');
  }
}

async function resolveViewAccess(
  client: PhenomenaSliceBRepositoryClient,
  actorId: string,
  savedViewId: string,
  token: string | undefined,
): Promise<{ view: PhenomenaSavedViewRecord; identity: ReturnType<typeof phenomenaViewIdentity>; grant: PhenomenaShareGrantV1 | null; grantId: string | null }> {
  const { view, identity } = await getPublishedView(client, savedViewId);
  if (view.ownerId === actorId) return { view, identity, grant: null, grantId: null };
  if (!token) throw new PhenomenaSliceBRuntimeError('FORBIDDEN', 'The saved view is private to its owner');
  const digest = hashPhenomenaShareToken(token);
  const grant = await client.phenomenaShareGrant.findUnique({ where: { tokenDigest: digest }, select: { id: true, savedViewId: true, ownerId: true, tokenDigest: true, audience: true, expiresAt: true, revocationVersion: true, revokedAt: true, createdAt: true } });
  assertShareGrantLookup(grant, savedViewId, token);
  const parsedGrant = grantContract(grant, identity);
  assertShareGrantActive(parsedGrant, identity, view.shareRevocationVersion);
  return { view, identity, grant: parsedGrant, grantId: grant.id };
}

function mapGridResult(result: Awaited<ReturnType<typeof queryPhenomenaGrid>>): PhenomenaGridResultV1 {
  return parsePhenomenaGridResult({
    version: 'phenomena-grid-v1',
    datasetVersionId: result.datasetVersionId,
    layerSlug: result.layerSlug,
    cellSize: result.cellSize,
    queryHash: result.queryHash,
    provenanceHash: hashStable({ datasetVersionId: result.datasetVersionId, layerSlug: result.layerSlug, queryHash: result.queryHash, cellSize: result.cellSize, sourceAttribution: result.sourceAttribution }),
    cells: result.cells,
    truncated: result.truncated,
    ...(result.count === undefined ? {} : { count: result.count }),
  });
}

async function queryGridForView(client: PhenomenaSliceBRepositoryClient, view: PhenomenaSavedViewRecord, cellSize: number | undefined, includeCount: boolean): Promise<PhenomenaGridResultV1> {
  const result = await queryPhenomenaGrid(client, {
    datasetVersionId: view.datasetVersionId,
    layerSlug: view.layerSlug,
    mode: 'GRID',
    filterAst: view.filterAst as never,
    ...(cellSize === undefined ? {} : { cellSize }),
    includeCount,
  });
  return mapGridResult(result);
}

export async function queryPhenomenaSharedGrid(client: PhenomenaSliceBRepositoryClient, actorId: string, input: unknown) {
  const parsed = gridQueryInputSchema.parse(input);
  const { view } = await resolveViewAccess(client, actorId, parsed.savedViewId, parsed.token);
  return queryGridForView(client, view, parsed.cellSize, parsed.includeCount);
}

export async function redeemPhenomenaShareGrant(client: PhenomenaSliceBRepositoryClient, actorId: string, input: unknown) {
  const parsed = gridQueryInputSchema.pick({ savedViewId: true, token: true }).parse(input);
  const { identity, grant, grantId } = await resolveViewAccess(client, actorId, parsed.savedViewId, parsed.token);
  return {
    savedViewId: identity.savedViewId,
    datasetVersionId: identity.datasetVersionId,
    layerSlug: identity.layerSlug,
    viewHash: identity.viewHash,
    shared: Boolean(grant),
    grantHash: grant && grantId ? canonicalPhenomenaShareGrantHash(grant) : null,
  };
}

export async function createPhenomenaShareGrant(client: PhenomenaSliceBRepositoryClient, ownerId: string, input: unknown, now = new Date()) {
  const parsed = shareGrantInputSchema.parse(input);
  const { view, identity } = await getPublishedView(client, parsed.savedViewId);
  if (view.ownerId !== ownerId) throw new PhenomenaSliceBRuntimeError('FORBIDDEN', 'Only the saved-view owner can create a share grant');
  const expiry = normalizePhenomenaShareExpiry(parsed.expiresAt, now);
  const issued = issuePhenomenaShareToken();
  const grant = await client.phenomenaShareGrant.create({
    data: {
      savedViewId: view.id,
      ownerId,
      tokenDigest: issued.digest,
      audience: parsed.audience,
      expiresAt: expiry,
      revocationVersion: view.shareRevocationVersion,
    },
    select: { id: true, audience: true, expiresAt: true, revocationVersion: true, createdAt: true },
  });
  const contract = grantContract({ ...grant, savedViewId: view.id, ownerId, revokedAt: null }, identity);
  return { grantId: grant.id, token: issued.token, grant: contract, grantHash: canonicalPhenomenaShareGrantHash(contract) };
}

export async function listPhenomenaShareGrants(client: PhenomenaSliceBRepositoryClient, ownerId: string, savedViewId: string) {
  const { view, identity } = await getPublishedView(client, savedViewId);
  if (view.ownerId !== ownerId) throw new PhenomenaSliceBRuntimeError('FORBIDDEN', 'Only the saved-view owner can list share grants');
  const grants = await client.phenomenaShareGrant.findMany({ where: { savedViewId }, orderBy: { createdAt: 'desc' }, select: { id: true, savedViewId: true, ownerId: true, audience: true, expiresAt: true, revocationVersion: true, revokedAt: true, createdAt: true } });
  return grants.map((grant) => ({ id: grant.id, audience: grant.audience, expiresAt: grant.expiresAt.toISOString(), revokedAt: grant.revokedAt?.toISOString() ?? null, createdAt: grant.createdAt.toISOString(), revocationVersion: grant.revocationVersion, grantHash: canonicalPhenomenaShareGrantHash(grantContract(grant, identity)) }));
}

export async function revokePhenomenaShareGrants(client: PhenomenaSliceBRepositoryClient, ownerId: string, savedViewId: string) {
  const { view } = await getPublishedView(client, savedViewId);
  if (view.ownerId !== ownerId) throw new PhenomenaSliceBRuntimeError('FORBIDDEN', 'Only the saved-view owner can revoke share grants');
  if (view.shareRevocationVersion >= 2_147_483_647) throw new PhenomenaSliceBRuntimeError('REVOCATION_OVERFLOW', 'Share revocation limit reached');
  const updated = await client.phenomenaSavedView.update({ where: { id: savedViewId }, data: { shareRevocationVersion: { increment: 1 } }, select: { shareRevocationVersion: true } });
  await client.phenomenaShareGrant.updateMany({ where: { savedViewId, revokedAt: null }, data: { revokedAt: new Date() } });
  return { savedViewId, revocationVersion: updated.shareRevocationVersion };
}

export async function createPhenomenaCanvasEvidenceBinding(
  client: PhenomenaSliceBRepositoryClient,
  actorId: string,
  input: unknown,
  canWrite: boolean,
) {
  const parsed = canvasEvidenceInputSchema.parse(input);
  if (!canWrite) throw new PhenomenaSliceBRuntimeError('CANVAS_WRITE_FORBIDDEN', 'You do not have write access to this canvas');
  const { view, identity, grant, grantId } = await resolveViewAccess(client, actorId, parsed.savedViewId, parsed.token);
  const grid = await queryGridForView(client, view, parsed.cellSize, parsed.includeCount);
  const reference = parsePhenomenaCanvasEvidenceReference({
    version: 'phenomena-canvas-evidence-ref-v1',
    targetCanvas: parsed.targetCanvas,
    savedViewId: identity.savedViewId,
    datasetVersionId: identity.datasetVersionId,
    layerSlug: identity.layerSlug,
    viewHash: identity.viewHash,
    queryHash: grid.queryHash,
    provenanceHash: grid.provenanceHash,
    evidenceClass: parsed.evidenceClass,
    caveat: parsed.caveat,
    ...(parsed.sourceLocator ? { sourceLocator: parsed.sourceLocator } : {}),
    ...(grant && grantId ? { shareGrantHash: hashStable({ grantId, revocationVersion: grant.revocationVersion }) } : {}),
  });
  assertPhenomenaCanvasEvidenceMatchesView(reference, identity);
  const created = await client.phenomenaCanvasEvidenceBinding.create({
    data: { savedViewId: view.id, ownerId: actorId, targetCanvas: parsed.targetCanvas as PhenomenaCanvasTarget, targetCanvasId: parsed.targetCanvasId, reference: reference as Prisma.InputJsonValue, referenceHash: canonicalPhenomenaCanvasEvidenceHash(reference) },
    select: { id: true, targetCanvas: true, targetCanvasId: true, reference: true, referenceHash: true, createdAt: true },
  });
  return { id: created.id, targetCanvas: created.targetCanvas, targetCanvasId: created.targetCanvasId, reference: parsePhenomenaCanvasEvidenceReference(created.reference), referenceHash: created.referenceHash, createdAt: created.createdAt.toISOString() };
}

export type PhenomenaCanvasAccessCheck = (target: string, canvasId: string) => Promise<boolean>;

/** Lists bindings; each row is projected only when the actor still holds access to its target canvas. */
export async function listPhenomenaCanvasEvidenceBindings(client: PhenomenaSliceBRepositoryClient, actorId: string, input: unknown, canAccessCanvas: PhenomenaCanvasAccessCheck) {
  const parsed = gridQueryInputSchema.pick({ savedViewId: true, token: true }).parse(input);
  await resolveViewAccess(client, actorId, parsed.savedViewId, parsed.token);
  const bindings = await client.phenomenaCanvasEvidenceBinding.findMany({ where: { savedViewId: parsed.savedViewId }, orderBy: { createdAt: 'desc' }, select: { id: true, targetCanvas: true, targetCanvasId: true, reference: true, referenceHash: true, createdAt: true } });
  const visible: typeof bindings = [];
  for (const binding of bindings) {
    if (await canAccessCanvas(binding.targetCanvas, binding.targetCanvasId)) visible.push(binding);
  }
  return visible.map((binding) => ({ id: binding.id, targetCanvas: binding.targetCanvas, targetCanvasId: binding.targetCanvasId, reference: parsePhenomenaCanvasEvidenceReference(binding.reference), referenceHash: binding.referenceHash, createdAt: binding.createdAt.toISOString() }));
}
