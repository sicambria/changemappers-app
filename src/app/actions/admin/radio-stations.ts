'use server';

import { logActionError } from '@/lib/action-logger';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { RadioStationKind } from '@/lib/prisma-shared';
import { isRadioStationKind, validateRadioStationUrl } from '@/lib/radio-station-kind';
import { revalidatePath } from 'next/cache';

const RADIO_STATION_SELECT = {
  id: true,
  name: true,
  url: true,
  kind: true,
  embedUrl: true,
  attribution: true,
  genre: true,
  language: true,
  isActive: true,
  isDefault: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function adminGetRadioStationsAction() {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const stations = await prisma.radioStation.findMany({
    take: 250,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: RADIO_STATION_SELECT,
  });

  return { success: true as const, data: stations };
}

/** Trim an optional string to a non-empty value, else null. */
function trimOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed || null;
}

export type CreateRadioStationInput = {
  name: string;
  url: string;
  genre?: string;
  language?: string;
  kind?: string;
  embedUrl?: string;
  attribution?: string;
};

/** Validate create inputs; returns an error key (string) or null when valid. */
function validateCreateInput(name: string, url: string, kind: string): string | null {
  if (!name.trim() || !url.trim()) return 'Name and URL are required';
  if (!isRadioStationKind(kind)) return 'radioStations.errors.invalidKind';
  return validateRadioStationUrl(kind, url);
}

export async function adminCreateRadioStationAction(input: CreateRadioStationInput) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const { name, url, genre, language, kind = RadioStationKind.STREAM, embedUrl, attribution } = input;

  const inputError = validateCreateInput(name, url, kind);
  if (inputError) {
    return { success: false as const, error: inputError };
  }
  // `kind` is validated by validateCreateInput; assert for Prisma's enum type.
  const validatedKind = kind as RadioStationKind;

  try {
    const station = await prisma.radioStation.create({
      data: {
        name: name.trim(),
        url: url.trim(),
        kind: validatedKind,
        embedUrl: trimOrNull(embedUrl),
        attribution: trimOrNull(attribution),
        genre: trimOrNull(genre),
        language: trimOrNull(language),
      },
      select: RADIO_STATION_SELECT,
    });
    revalidatePath('/admin/radio-stations');
    return { success: true as const, data: station };
  } catch (error) {
    logActionError('[admin/radio-stations] Create failed', error);
    return { success: false as const, error: 'Failed to create radio station' };
  }
}

type UpdateData = { name?: string; url?: string; kind?: string; embedUrl?: string | null; attribution?: string | null; genre?: string | null; language?: string | null; isActive?: boolean; isDefault?: boolean; sortOrder?: number };

/** Validate kind/url on an update; resolves the effective kind from the row when not in the payload. Returns an i18n error key or null. */
async function validateUpdatePayload(id: string, data: UpdateData): Promise<string | null> {
  if (data.kind !== undefined && !isRadioStationKind(data.kind)) {
    return 'radioStations.errors.invalidKind';
  }
  if (data.url === undefined) return null;

  let effectiveKind = isRadioStationKind(data.kind) ? data.kind : undefined;
  if (effectiveKind === undefined) {
    const existing = await prisma.radioStation.findUnique({ where: { id }, select: { kind: true } });
    if (!existing) return null; // let the update throw a not-found below
    effectiveKind = existing.kind;
  }
  return validateRadioStationUrl(effectiveKind, data.url);
}

export async function adminUpdateRadioStationAction(
  id: string,
  data: UpdateData,
) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  const validationError = await validateUpdatePayload(id, data);
  if (validationError) {
    return { success: false as const, error: validationError };
  }

  // `kind` is validated above; narrow `string` → `RadioStationKind` for Prisma.
  const { kind, ...rest } = data;
  const updateData = isRadioStationKind(kind) ? { ...rest, kind } : rest;

  try {
    const station = await prisma.radioStation.update({
      where: { id },
      data: updateData,
      select: RADIO_STATION_SELECT,
    });
    revalidatePath('/admin/radio-stations');
    return { success: true as const, data: station };
  } catch (error) {
    logActionError('[admin/radio-stations] Update failed', error);
    return { success: false as const, error: 'Failed to update radio station' };
  }
}

export async function adminDeleteRadioStationAction(id: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data.isAdmin) {
    return { success: false as const, error: 'common:errors.unauthorized' };
  }

  try {
    await prisma.radioStation.delete({ where: { id } });
    revalidatePath('/admin/radio-stations');
    return { success: true as const };
  } catch (error) {
    logActionError('[admin/radio-stations] Delete failed', error);
    return { success: false as const, error: 'Failed to delete radio station' };
  }
}
