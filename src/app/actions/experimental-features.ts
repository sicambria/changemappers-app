'use server';

import { logActionError } from '@/lib/action-logger';
import { getCurrentUserData } from '@/lib/get-current-user';
import { prisma } from '@/lib/prisma';
import { effectivePrivileges } from '@/lib/privileged-2fa';
import { cohortsForFlagUser, getAllExperimentalFeatures, getAssignedFeatureSlugsForUser, isFeatureEnabledForUser } from '@/lib/experimental-features';
import type { ExperimentalFeature } from '@/lib/prisma';

export type ExperimentalFeatureWithUserState = ExperimentalFeature & {
  userOverride: boolean | null;
  effectiveEnabled: boolean;
};

// Drops override entries whose feature no longer exists, so deleted flags do
// not linger in user preferences. Extracted so the action stays readable.
async function pruneStaleFeatureOverrides(
  userId: string,
  userOverrides: Record<string, boolean>,
  enabledFeatures: ExperimentalFeature[],
): Promise<void> {
  const staleSlugs = Object.keys(userOverrides).filter(
    (slug) => !enabledFeatures.some((f) => f.slug === slug),
  );
  if (staleSlugs.length === 0) {
    return;
  }
  const cleaned = { ...userOverrides };
  for (const slug of staleSlugs) {
    delete cleaned[slug];
  }
  await prisma.user.update({
    where: { id: userId },
    data: { experimentalFeatureOverrides: cleaned },
  });
}

export async function getMyExperimentalFeaturesAction(): Promise<{
  success: boolean;
  data?: ExperimentalFeatureWithUserState[];
  error?: string;
}> {
  try {
    const userResult = await getCurrentUserData();
    if (!userResult.success || !userResult.data?.user) {
      return { success: false, error: 'Not authenticated' };
    }
    const userId = userResult.data.user.id;

    const [enabledFeatures, userRecord] = await Promise.all([
      getAllExperimentalFeatures(),
      prisma.user.findUnique({
        where: { id: userId },
        select: { experimentalFeatureOverrides: true, isAdmin: true, isTotpEnabled: true },
      }),
    ]);

    const globallyEnabled = enabledFeatures.filter((f) => f.globallyEnabled);
    const userOverrides = (userRecord?.experimentalFeatureOverrides ?? {}) as Record<string, boolean>;
    // Admin targeting (per-user grants + cohort grants such as 'admin') resolves
    // through the same assignment rung documented in isFeatureEnabledForUser.
    // Kill-first still holds: assignments never enable a globally-off feature,
    // so the one-action disable path (globallyEnabled = false) is preserved.
    const assignedSlugs = await getAssignedFeatureSlugsForUser(
      userId,
      cohortsForFlagUser({ isAdmin: effectivePrivileges(userRecord).isAdmin }),
    );

    await pruneStaleFeatureOverrides(userId, userOverrides, enabledFeatures);

    const result: ExperimentalFeatureWithUserState[] = globallyEnabled.map((f) => {
      const userOverride = f.slug in userOverrides ? Boolean(userOverrides[f.slug]) : null;
      return {
        ...f,
        userOverride,
        effectiveEnabled: isFeatureEnabledForUser(f, userOverrides, assignedSlugs.has(f.slug)),
      };
    });

    return { success: true, data: result };
  } catch (error) {
    logActionError('Error fetching experimental features', error);
    return { success: false, error: 'Failed to load experimental features' };
  }
}

export async function updateExperimentalFeatureOverridesAction(
  overrides: Record<string, boolean>,
): Promise<{ success: boolean; error?: string }> {
  try {
    const userResult = await getCurrentUserData();
    if (!userResult.success || !userResult.data?.user) {
      return { success: false, error: 'Not authenticated' };
    }

    await prisma.user.update({
      where: { id: userResult.data.user.id },
      data: { experimentalFeatureOverrides: overrides },
    });

    return { success: true };
  } catch (error) {
    logActionError('Error updating experimental feature overrides', error);
    return { success: false, error: 'Failed to update experimental feature preferences' };
  }
}
