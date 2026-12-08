import { prisma, ExperimentalFeature, AuditAction } from '@/lib/prisma';
import { effectivePrivileges } from '@/lib/privileged-2fa';
import { createAuditLog } from '@/lib/audit';
import { logger } from '@/lib/logger';

let cachedFeatures: ExperimentalFeature[] | null = null;
let lastFetch = 0;
const CACHE_TTL = 30000;

// R1b tail: assert admin inside the mutators (defense in depth — the admin
// action layer gates too, but a direct lib import must not bypass authz).
// `actorId` is the CALLER principal: `userId` for the four feature
// mutators, `createdBy` for the four assignment mutators (where `userId`
// is the grant TARGET, not the actor). Denial writes nothing and audits
// nothing; mutations are rare admin ops so one extra lookup is acceptable.
async function assertExperimentalAdmin(actorId: string, action: string): Promise<boolean> {
  try {
    const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { isAdmin: true, isTotpEnabled: true } });
    if (effectivePrivileges(actor).isAdmin) return true;
  } catch {
    // Fall through to fail-closed denial on any lookup failure.
  }
  // Structured log on the action only (no actor PII in plaintext logs).
  logger.error({ msg: '[experimental-features] Denied non-admin mutation', action });
  return false;
}

export async function getAllExperimentalFeatures(): Promise<ExperimentalFeature[]> {
  const now = Date.now();
  if (cachedFeatures && now - lastFetch < CACHE_TTL) {
    return cachedFeatures;
  }

  try {
    const features = await prisma.experimentalFeature.findMany({
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      select: {
        id: true,
        slug: true,
        label: true,
        description: true,
        globallyEnabled: true,
        optInByDefault: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    cachedFeatures = features;
    lastFetch = now;
    return features;
  } catch {
    return cachedFeatures ?? [];
  }
}

export async function getGloballyEnabledFeatures(): Promise<ExperimentalFeature[]> {
  const all = await getAllExperimentalFeatures();
  return all.filter((f) => f.globallyEnabled);
}

export function isFeatureEnabledForUser(
  feature: ExperimentalFeature | undefined,
  userOverrides: Record<string, boolean> | null | undefined,
  isAssignedByAdmin?: boolean,
): boolean {
  if (!feature?.globallyEnabled) return false;

  // Precedence ladder (global kill first, then assignment, then self-service):
  // globallyEnabled → admin assignment → user self-override → !optInByDefault.
  // "Admin assignment" covers both row kinds: a per-user grant for this user
  // and a cohort grant whose role is in the caller's cohorts (resolved to this
  // boolean by getAssignedFeatureSlugsForUser — see cohortsForFlagUser).
  // A dark deploy is `globallyEnabled: true` + `optInByDefault: true` (so nobody
  // gets it by default) + assignment rows for the beta cohort. The documented
  // one-action disable path is flipping `globallyEnabled` to false, which
  // retracts the feature for everyone including assignees (fail-closed parity
  // with the kill-switch system in `src/lib/security/kill-switch.ts`).
  if (isAssignedByAdmin) return true;

  if (userOverrides && feature.slug in userOverrides) {
    return userOverrides[feature.slug];
  }

  return !feature.optInByDefault;
}

export async function toggleGlobalFeature(
  slug: string,
  enabled: boolean,
  userId: string,
  userEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(userId, 'toggleGlobalFeature'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    const previous = await getAllExperimentalFeatures();
    const prevFeature = previous.find((f) => f.slug === slug);

    await prisma.experimentalFeature.update({
      where: { slug },
      data: { globallyEnabled: enabled },
    });

    // Invalidate (never refresh in place): a concurrent writer's row would
    // otherwise be silently clobbered in-cache until TTL expiry (R1b tail).
    cachedFeatures = null;

    await createAuditLog({
      userId,
      userEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeature',
      entityId: slug,
      previousState: prevFeature ? { globallyEnabled: prevFeature.globallyEnabled } : undefined,
      newState: { globallyEnabled: enabled },
      metadata: { feature: slug },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to toggle ${slug}:`, error);
    return { success: false, error: 'Failed to toggle feature' };
  }
}

export async function setOptInDefault(
  slug: string,
  optInByDefault: boolean,
  userId: string,
  userEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(userId, 'setOptInDefault'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    const previous = await getAllExperimentalFeatures();
    const prevFeature = previous.find((f) => f.slug === slug);

    await prisma.experimentalFeature.update({
      where: { slug },
      data: { optInByDefault },
    });

    // Invalidate (never refresh in place) — see toggleGlobalFeature.
    cachedFeatures = null;

    await createAuditLog({
      userId,
      userEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeature',
      entityId: slug,
      previousState: prevFeature ? { optInByDefault: prevFeature.optInByDefault } : undefined,
      newState: { optInByDefault },
      metadata: { feature: slug },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to set opt-in default for ${slug}:`, error);
    return { success: false, error: 'Failed to update feature default' };
  }
}

export async function createFeature(
  slug: string,
  label: string,
  description: string | undefined,
  userId: string,
  userEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(userId, 'createFeature'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    await prisma.experimentalFeature.create({
      data: { slug, label, description },
    });

    // Invalidate (never append in place) — see toggleGlobalFeature.
    cachedFeatures = null;

    await createAuditLog({
      userId,
      userEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeature',
      entityId: slug,
      newState: { slug, label, description },
      metadata: { action: 'create' },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to create ${slug}:`, error);
    return { success: false, error: 'Failed to create feature' };
  }
}

export async function deleteFeature(
  slug: string,
  userId: string,
  userEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(userId, 'deleteFeature'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    // No FK links ExperimentalFeatureAssignment to ExperimentalFeature, so the
    // feature delete cannot cascade: remove assignment rows for the slug FIRST.
    // Before-order is the safe order — if the feature delete below throws, the
    // feature still exists and retry works; feature-first order would leave
    // orphan rows that silently re-grant on slug recreation.
    await prisma.experimentalFeatureAssignment.deleteMany({ where: { featureSlug: slug } });
    await prisma.experimentalFeature.delete({ where: { slug } });

    // Invalidate (never filter in place) — see toggleGlobalFeature: a
    // concurrent create between our read and this write would otherwise be
    // resurrected as a stale filtered array with a fresh timestamp.
    cachedFeatures = null;
    cachedAssignments = null;

    await createAuditLog({
      userId,
      userEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeature',
      entityId: slug,
      metadata: { action: 'delete' },
    });

    return { success: true };
  } catch (error) {
    logger.error({ msg: `[experimental-features] Failed to delete ${slug}`, err: error instanceof Error ? error.message : String(error) });
    return { success: false, error: 'Failed to delete feature' };
  }
}

export function clearExperimentalFeaturesCacheForTests() {
  cachedFeatures = null;
  lastFetch = 0;
}

let cachedAssignments: { userId: string | null; featureSlug: string; role: string | null }[] | null = null;
let lastAssignmentsFetch = 0;

// Global cohort vocabulary for targeted rollout. Today exactly {admin} — one
// cohort row beats N per-user rows and survives admin-set churn. Extend this
// list AND the role_vocab CHECK in the assignment migration together when a
// second cohort appears (see the model comment in prisma/schema.prisma).
export const FEATURE_COHORTS = ['admin'] as const;
export type FeatureCohort = (typeof FEATURE_COHORTS)[number];

export function isFeatureCohort(value: string): value is FeatureCohort {
  return (FEATURE_COHORTS as readonly string[]).includes(value);
}

// Maps a user to the cohorts they belong to for flag resolution. Single
// source so every caller wires the same vocabulary.
export function cohortsForFlagUser(user: { isAdmin?: boolean } | null | undefined): FeatureCohort[] {
  return user?.isAdmin ? ['admin'] : [];
}

// Scale note: this is a whole-table scan cached for 30s (CACHE_TTL) shared by
// all callers — one DB round-trip per TTL window, filtered in memory per user.
// Acceptable at beta-cohort scale (tens of assignees); if assignments ever grow
// past cohort size, switch to a per-user `where: { userId }` query instead.
export async function getAssignedFeatureSlugsForUser(userId: string, cohorts: string[] = []): Promise<Set<string>> {
  const now = Date.now();
  if (!cachedAssignments || now - lastAssignmentsFetch >= CACHE_TTL) {
    try {
      cachedAssignments = await prisma.experimentalFeatureAssignment.findMany({
        select: { userId: true, featureSlug: true, role: true },
      });
      lastAssignmentsFetch = now;
    } catch {
      return new Set();
    }
  }
  return new Set(
    cachedAssignments
      .filter((a) => a.userId === userId || (a.role != null && cohorts.includes(a.role)))
      .map((a) => a.featureSlug),
  );
}

export async function grantFeatureAssignment(
  slug: string,
  userId: string,
  createdBy: string,
  createdByEmail: string,
): Promise<{ success: boolean; error?: string }> {
  // `userId` is the grant TARGET — the actor is `createdBy`.
  if (!(await assertExperimentalAdmin(createdBy, 'grantFeatureAssignment'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    await prisma.experimentalFeatureAssignment.upsert({
      where: { featureSlug_userId: { featureSlug: slug, userId } },
      create: { featureSlug: slug, userId, createdBy },
      update: { createdBy },
    });
    cachedAssignments = null;

    await createAuditLog({
      userId: createdBy,
      userEmail: createdByEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeatureAssignment',
      entityId: `${slug}:${userId}`,
      newState: { featureSlug: slug, userId },
      metadata: { action: 'grant', feature: slug },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to grant ${slug} to ${userId}:`, error);
    return { success: false, error: 'Failed to grant feature assignment' };
  }
}

export async function revokeFeatureAssignment(
  slug: string,
  userId: string,
  createdBy: string,
  createdByEmail: string,
): Promise<{ success: boolean; error?: string }> {
  // `userId` is the revoke TARGET — the actor is `createdBy`.
  if (!(await assertExperimentalAdmin(createdBy, 'revokeFeatureAssignment'))) {
    return { success: false, error: 'Admin required' };
  }
  try {
    await prisma.experimentalFeatureAssignment.deleteMany({
      where: { featureSlug: slug, userId },
    });
    cachedAssignments = null;

    await createAuditLog({
      userId: createdBy,
      userEmail: createdByEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeatureAssignment',
      entityId: `${slug}:${userId}`,
      metadata: { action: 'revoke', feature: slug },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to revoke ${slug} from ${userId}:`, error);
    return { success: false, error: 'Failed to revoke feature assignment' };
  }
}

export async function grantCohortAssignment(
  slug: string,
  role: string,
  createdBy: string,
  createdByEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(createdBy, 'grantCohortAssignment'))) {
    return { success: false, error: 'Admin required' };
  }
  if (!isFeatureCohort(role)) {
    return { success: false, error: 'Unknown feature cohort' };
  }
  try {
    await prisma.experimentalFeatureAssignment.upsert({
      where: { featureSlug_role: { featureSlug: slug, role } },
      create: { featureSlug: slug, role, createdBy },
      update: { createdBy },
    });
    cachedAssignments = null;

    await createAuditLog({
      userId: createdBy,
      userEmail: createdByEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeatureAssignment',
      entityId: `${slug}:cohort:${role}`,
      newState: { featureSlug: slug, role },
      metadata: { action: 'grant-cohort', feature: slug, role },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to grant ${slug} to cohort ${role}:`, error);
    return { success: false, error: 'Failed to grant feature cohort assignment' };
  }
}

export async function revokeCohortAssignment(
  slug: string,
  role: string,
  createdBy: string,
  createdByEmail: string,
): Promise<{ success: boolean; error?: string }> {
  if (!(await assertExperimentalAdmin(createdBy, 'revokeCohortAssignment'))) {
    return { success: false, error: 'Admin required' };
  }
  if (!isFeatureCohort(role)) {
    return { success: false, error: 'Unknown feature cohort' };
  }
  try {
    await prisma.experimentalFeatureAssignment.deleteMany({
      where: { featureSlug: slug, role },
    });
    cachedAssignments = null;

    await createAuditLog({
      userId: createdBy,
      userEmail: createdByEmail,
      action: AuditAction.EXPERIMENTAL_FEATURE_TOGGLE,
      entityType: 'ExperimentalFeatureAssignment',
      entityId: `${slug}:cohort:${role}`,
      metadata: { action: 'revoke-cohort', feature: slug, role },
    });

    return { success: true };
  } catch (error) {
    console.error(`[experimental-features] Failed to revoke ${slug} from cohort ${role}:`, error);
    return { success: false, error: 'Failed to revoke feature cohort assignment' };
  }
}

export async function listCohortAssignments(
  slug: string,
): Promise<{ role: string; createdBy: string; createdAt: Date }[]> {
  try {
    const rows = await prisma.experimentalFeatureAssignment.findMany({
      where: { featureSlug: slug, role: { not: null } },
      select: { role: true, createdBy: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    // Narrow instead of casting: if the where clause ever changes, cohort rows
    // stay cohort rows (role non-null) rather than leaking nulls to callers.
    return rows
      .filter((r): r is typeof r & { role: string } => r.role !== null)
      .map(({ role, createdBy, createdAt }) => ({ role, createdBy, createdAt }));
  } catch {
    return [];
  }
}

export async function listFeatureAssignments(
  slug: string,
): Promise<{ userId: string | null; role: string | null; createdBy: string; createdAt: Date }[]> {
  try {
    return await prisma.experimentalFeatureAssignment.findMany({
      where: { featureSlug: slug },
      select: { userId: true, role: true, createdBy: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  } catch {
    return [];
  }
}

export function clearFeatureAssignmentsCacheForTests() {
  cachedAssignments = null;
  lastAssignmentsFetch = 0;
}
