'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/get-current-user';
import prisma, { Prisma } from '@/lib/prisma';
import { booleanFlagMapSchema } from '@/lib/validations/profile';

export async function saveFeaturePreferencesAction(
  rawPrefs: Record<string, boolean>,
): Promise<{ success: boolean; error?: string }> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) redirect('/login');

  const parsed = booleanFlagMapSchema.safeParse(rawPrefs);
  if (!parsed.success) return { success: false, error: 'Invalid feature preferences' };
  const prefs = parsed.data;

  await prisma.user.update({
    where: { id: auth.data.id },
    data: { featureVisibilityPreferences: prefs },
    select: { id: true },
  });
  revalidatePath('/settings');
  return { success: true };
}

export async function resetFeaturePreferencesAction(): Promise<{ success: boolean; error?: string }> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) redirect('/login');

  await prisma.user.update({
    where: { id: auth.data.id },
    data: { featureVisibilityPreferences: Prisma.JsonNull },
    select: { id: true },
  });
  revalidatePath('/settings');
  return { success: true };
}
