'use server';

import { getCurrentUser } from '@/lib/get-current-user';
import {
  getAllExperimentalFeatures,
  toggleGlobalFeature,
  setOptInDefault,
  createFeature,
  deleteFeature,
  grantFeatureAssignment,
  revokeFeatureAssignment,
  grantCohortAssignment,
  revokeCohortAssignment,
  listFeatureAssignments,
  listCohortAssignments,
  FEATURE_COHORTS,
} from '@/lib/experimental-features';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';

export async function getExperimentalFeaturesAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const features = await getAllExperimentalFeatures();
  return { success: true as const, data: features };
}

export async function toggleGlobalFeatureAction(
  slug: string,
  enabled: boolean,
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await toggleGlobalFeature(slug, enabled, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function setOptInDefaultAction(
  slug: string,
  optInByDefault: boolean,
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await setOptInDefault(slug, optInByDefault, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function createExperimentalFeatureAction(
  slug: string,
  label: string,
  description?: string,
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await createFeature(slug, label, description, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function deleteExperimentalFeatureAction(slug: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await deleteFeature(slug, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export interface AssignmentTarget {
  targetUserId?: string;
  targetEmail?: string;
}

export interface FeatureAssignee {
  userId: string | null;
  role: string | null;
  email: string | null;
  createdBy: string;
  createdAt: Date;
}

// Resolves an admin-supplied target to a user id. Accepts exactly one of
// targetUserId / targetEmail; rejects zero or both without disclosing which
// user (if any) exists. Admins can already list every user email via
// adminGetUsers, so email lookup here adds no new enumeration surface.
async function resolveAssignmentUserId(target: AssignmentTarget): Promise<string | null> {
  const { targetUserId, targetEmail } = target;
  if ((targetUserId ? 1 : 0) + (targetEmail ? 1 : 0) !== 1) {
    return null;
  }
  if (targetUserId) {
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    return user?.id ?? null;
  }
  const user = await prisma.user.findFirst({
    where: { email: { equals: targetEmail as string, mode: 'insensitive' } },
    select: { id: true },
  });
  return user?.id ?? null;
}

export async function grantFeatureAssignmentAction(slug: string, target: AssignmentTarget) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const userId = await resolveAssignmentUserId(target);
  if (!userId) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await grantFeatureAssignment(slug, userId, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function revokeFeatureAssignmentAction(slug: string, targetUserId: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await revokeFeatureAssignment(slug, targetUserId, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function grantCohortAssignmentAction(slug: string, role: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await grantCohortAssignment(slug, role, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function revokeCohortAssignmentAction(slug: string, role: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const result = await revokeCohortAssignment(slug, role, auth.data.id, auth.data.email);
  if (result.success) {
    revalidatePath('/admin');
  }
  return result;
}

export async function listFeatureAssignmentsAction(slug: string): Promise<{
  success: boolean;
  data?: { assignees: FeatureAssignee[]; cohorts: string[] };
  error?: string;
}> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false, error: 'common:errors.unauthorized' };
  }

  const [userRows, cohortRows] = await Promise.all([
    listFeatureAssignments(slug),
    listCohortAssignments(slug),
  ]);
  const userIds = [...new Set(userRows.map((r) => r.userId).filter((id): id is string => id !== null))];
  // ALLOW_UNPAGINATED_ADMIN_QUERY(2027-05-13,@feature-flag-targeted-rollout):
  // bounded by construction — userIds comes from this slug's assignment rows
  // read just above (cohort scale, tens of rows), so the `in` filter below can
  // never scan the user table. Revisit if per-feature assignees grow past cohort scale.
  const users = userIds.length > 0
    ? await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true },
    })
    : [];
  const emailById = new Map(users.map((u) => [u.id, u.email]));

  return {
    success: true,
    data: {
      assignees: [
        ...userRows
          .filter((r) => r.userId !== null)
          .map((r) => ({
            userId: r.userId,
            role: null as string | null,
            email: r.userId ? (emailById.get(r.userId) ?? null) : null,
            createdBy: r.createdBy,
            createdAt: r.createdAt,
          })),
        ...cohortRows.map((r) => ({
          userId: null as string | null,
          role: r.role,
          email: null as string | null,
          createdBy: r.createdBy,
          createdAt: r.createdAt,
        })),
      ],
      cohorts: [...FEATURE_COHORTS],
    },
  };
}
