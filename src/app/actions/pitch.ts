'use server';
import { flattenError } from 'zod';

import { revalidateTag } from 'next/cache';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import {
  createPitchSchema,
  updatePitchSchema,
  pitchFiltersSchema,
  relatedPitchesSchema,
  type RelatedPitchesInput,
  endorsePitchSchema,
  archivePitchSchema,
  type CreatePitchInput,
  type UpdatePitchInput,
  type PitchFiltersInput,
} from '@/lib/validations/pitch';
import {
  CACHE_TAG_PITCHES,
  pitchTag,
} from '@/lib/cache-tags';
import type { ApiResponse } from '@/types/modalities';
import { runAction } from '@/lib/server-action-wrapper';
import { pickProvidedKeys } from '@/lib/pick-provided-keys';
import { getCommunityRole } from '@/lib/permissions/community';
import { redactHiddenCardFields } from '@/lib/profile-exposure';

export type PitchDetail = {
  id: string;
  name: string;
  summary: string;
  location: string;
  website: string | null;
  language: string;
  localContext: string;
  systemicChallenge: string;
  vision: string;
  expectedOutcomes: string;
  teamDescription: string;
  experience: string | null;
  evidenceLinks: string[];
  temporalClass: string;
  license: string;
  protocolLabels: string[];
  casesWithProvenance: boolean;
  notInRoomAck: string | null;
  stage: string;
  mainObstacles: string;
  needsSkills: string[];
  needsFunding: boolean;
  fundingAmount: number | null;
  fundingCurrency: string | null;
  needsPartners: boolean;
  needsVolunteers: boolean;
  needsKnowledge: string | null;
  needsOther: string | null;
  callToAction: string;
  contactEmail: string | null;
  contactVisibility: string;
  usePlatformMessaging: boolean;
  status: string;
  publishedAt: Date | null;
  topicTags: string[];
  authorId: string;
  communityId: string | null;
  initiativeId: string | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  author: {
    id: string;
    name: string;
    displayName: string | null;
    profilePhoto: string | null;
    primaryLanguage: string | null;
    spokenLanguages: string[];
  };
  community: { id: string; name: string } | null;
  rdgTags: Array<{
    rdg: {
      id: string;
      key: string;
      label: string;
      labelHu: string | null;
      category: string;
    };
  }>;
  endorsements: Array<{
    id: string;
    message: string | null;
    createdAt: Date;
    endorser: {
      id: string;
      name: string;
      displayName: string | null;
      profilePhoto: string | null;
    };
  }>;
  _count: {
    endorsements: number;
  };
};

export type PitchCard = {
  id: string;
  name: string;
  summary: string;
  location: string;
  stage: string;
  needsFunding: boolean;
  needsPartners: boolean;
  needsVolunteers: boolean;
  needsSkills: string[];
  User: {
    name: string;
    displayName: string | null;
    profilePhoto: string | null;
  };
  rdgTags: Array<{
    RegenerativeGoal: {
      key: string;
      label: string;
      labelHu: string | null;
    };
  }>;
  _count: {
    endorsements: number;
  };
};

// Shared detail select (getPitchDetail + list actions): one definition so the
// projection cannot drift between readers; also keeps each reader under the
// clean-code function-length ratchet.
const PITCH_DETAIL_SELECT = {
        id: true,
        name: true,
        summary: true,
        location: true,
        website: true,
        language: true,
        localContext: true,
        systemicChallenge: true,
        vision: true,
        expectedOutcomes: true,
        teamDescription: true,
        experience: true,
        evidenceLinks: true,
        temporalClass: true,
        license: true,
        protocolLabels: true,
        casesWithProvenance: true,
        notInRoomAck: true,
        stage: true,
        mainObstacles: true,
        needsSkills: true,
        needsFunding: true,
        fundingAmount: true,
        fundingCurrency: true,
        needsPartners: true,
        needsVolunteers: true,
        needsKnowledge: true,
        needsOther: true,
        callToAction: true,
        contactEmail: true,
        contactVisibility: true,
        usePlatformMessaging: true,
        status: true,
        publishedAt: true,
        topicTags: true,
        authorId: true,
        communityId: true,
        initiativeId: true,
        createdAt: true,
        updatedAt: true,
        archivedAt: true,
        User: {
          select: {
            id: true,
            name: true,
            displayName: true,
            profilePhoto: true,
            primaryLanguage: true,
            spokenLanguages: true,
            federationSettings: true,
          },
        },
        Community: {
          select: { id: true, name: true },
        },
        PitchRDGTag: {
          select: {
            RegenerativeGoal: {
              select: { id: true, key: true, label: true, labelHu: true, category: true },
            },
          },
        },
        PitchEndorsement: {
          select: {
            id: true,
            message: true,
            createdAt: true,
            User: {
              select: { id: true, name: true, displayName: true, profilePhoto: true, primaryLanguage: true, spokenLanguages: true, federationSettings: true },
            },
          },
          orderBy: { createdAt: 'desc' as const },
          take: 10,
        },
        _count: {
          select: { PitchEndorsement: true },
        },
};

async function getPitchDetail(id: string) {
  return prisma.pitch.findUnique({
    where: { id },
    select: PITCH_DETAIL_SELECT,
  });
}

// Caller-supplied association FKs must be authorized on BOTH create and update
// (AUDIT-20260628-003): communityId requires membership; initiativeId must be the author's.
async function pitchAssociationsAuthorized(
  userId: string,
  data: { communityId?: string | null; initiativeId?: string | null },
): Promise<boolean> {
  if (data.communityId) {
    if (!(await getCommunityRole(userId, data.communityId))) return false;
  }
  if (data.initiativeId) {
    const init = await prisma.initiative.findUnique({
      where: { id: data.initiativeId },
      select: { createdById: true },
    });
    if (init?.createdById !== userId) return false;
  }
  return true;
}

// Platform-membership mirror of the community contact gate
// (src/app/actions/community/query.ts showContact): pitch rows have no
// per-object membership list, so any authenticated viewer counts as a platform
// member. Anonymous viewers never receive the email (anti-scrape floor).
function resolvePitchContactVisibility(
  visibility: string,
  viewer: { id: string; isAdmin?: boolean } | null,
  authorId: string,
): boolean {
  if (viewer && (viewer.id === authorId || viewer.isAdmin === true)) return true;
  if (!viewer) return false;
  if (visibility === 'HIDDEN') return false;
  return true;
}

type PitchDetailRow = NonNullable<Awaited<ReturnType<typeof getPitchDetail>>>;
type PitchViewer = { id: string; isAdmin?: boolean } | null;

// Single projection from a detail row to the public PitchDetail shape, applying
// the contact-visibility strip. Shared by get/list readers so the mapping cannot
// drift (and keeps the reader arrows under the complexity/length ratchets).
function toPitchDetail(row: PitchDetailRow, viewer: PitchViewer): PitchDetail {
  // The raw User / PitchEndorsement rows (unredacted, with exposure settings) must not travel with the spread.
  const { User, PitchEndorsement, ...pitch } = row;
  return {
    ...pitch,
    contactEmail: resolvePitchContactVisibility(pitch.contactVisibility, viewer, pitch.authorId)
      ? pitch.contactEmail
      : null,
    author: redactHiddenCardFields(User, viewer?.id),
    community: pitch.Community,
    rdgTags: pitch.PitchRDGTag.map(t => ({ rdg: t.RegenerativeGoal })),
    endorsements: PitchEndorsement.map(e => ({
      id: e.id,
      message: e.message,
      createdAt: e.createdAt,
      endorser: redactHiddenCardFields(e.User, viewer?.id),
    })),
    _count: { endorsements: pitch._count?.PitchEndorsement ?? 0 },
  };
}

export async function createPitchAction(
  input: CreatePitchInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createPitchAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = createPitchSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const { rdgTags, ...pitchData } = parsed.data;

  // AUDIT-20260628-003: communityId/initiativeId are caller-supplied — authorize both.
  if (!(await pitchAssociationsAuthorized(auth.data.id, pitchData))) {
    return { success: false, error: 'Unauthorized' };
  }

  const pitch = await prisma.pitch.create({
    data: {
      ...pitchData,
      authorId: auth.data.id,
      PitchRDGTag: {
        create: rdgTags.map((rdgKey) => ({
          RegenerativeGoal: { connect: { key: rdgKey } },
        })),
      },
    },
    select: { id: true },
  });

  revalidateTag(CACHE_TAG_PITCHES, 'default');
  return { success: true, data: { id: pitch.id } };
  });
}

export async function updatePitchAction(
  pitchId: string,
  input: UpdatePitchInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('updatePitchAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const existingPitch = await prisma.pitch.findUnique({
    where: { id: pitchId },
    select: { authorId: true, status: true },
  });

  if (!existingPitch) return { success: false, error: 'Pitch not found' };
  if (existingPitch.authorId !== auth.data.id) {
    return { success: false, error: 'Not authorized to edit this pitch' };
  }

  const parsed = updatePitchSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  // Write only caller-sent keys: zod `.partial()` re-injects schema `.default()`
  // values for omitted fields, which would silently reset them on every edit.
  const { rdgTags, ...pitchData } = pickProvidedKeys(parsed.data, input);

  // AUDIT-20260628-003 parity for the update path (the create-path gate does not cover edits).
  if (!(await pitchAssociationsAuthorized(auth.data.id, pitchData))) {
    return { success: false, error: 'Unauthorized' };
  }

  await prisma.$transaction(async (tx) => {
    await tx.pitch.update({
      where: { id: pitchId },
      data: pitchData,
    });

    if (rdgTags !== undefined) {
      await tx.pitchRDGTag.deleteMany({ where: { pitchId } });
      if (rdgTags.length > 0) {
        await tx.pitch.update({
          where: { id: pitchId },
          data: {
            PitchRDGTag: {
              create: rdgTags.map((rdgKey) => ({
                RegenerativeGoal: { connect: { key: rdgKey } },
              })),
            },
          },
        });
      }
    }
  });

  revalidateTag(CACHE_TAG_PITCHES, 'default');
  revalidateTag(pitchTag(pitchId), 'default');
  return { success: true, data: { id: pitchId } };
  });
}

export async function publishPitchAction(
  pitchId: string,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('publishPitchAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const pitch = await prisma.pitch.findUnique({
    where: { id: pitchId },
    select: { authorId: true, status: true },
  });

  if (!pitch) return { success: false, error: 'Pitch not found' };
  if (pitch.authorId !== auth.data.id) {
    return { success: false, error: 'Not authorized' };
  }
  if (pitch.status !== 'DRAFT') {
    return { success: false, error: 'Only draft pitches can be published' };
  }

  await prisma.pitch.update({
    where: { id: pitchId },
    data: {
      status: 'PUBLISHED',
      publishedAt: new Date(),
    },
  });

  revalidateTag(CACHE_TAG_PITCHES, 'default');
  revalidateTag(pitchTag(pitchId), 'default');
  return { success: true, data: { id: pitchId } };
  });
}

export async function archivePitchAction(
  input: { pitchId: string; reason?: string },
): Promise<ApiResponse<void>> {
  return runAction('archivePitchAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = archivePitchSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const pitch = await prisma.pitch.findUnique({
    where: { id: parsed.data.pitchId },
    select: { authorId: true, status: true },
  });

  if (!pitch) return { success: false, error: 'Pitch not found' };
  if (pitch.authorId !== auth.data.id) {
    return { success: false, error: 'Not authorized' };
  }

  await prisma.pitch.update({
    where: { id: parsed.data.pitchId },
    data: {
      status: 'ARCHIVED',
      archivedAt: new Date(),
    },
  });

  revalidateTag(CACHE_TAG_PITCHES, 'default');
  revalidateTag(pitchTag(parsed.data.pitchId), 'default');
  return { success: true, data: undefined };
  });
}

export async function getPitchAction(
  pitchId: string,
): Promise<ApiResponse<PitchDetail>> {
  return runAction('getPitchAction', async () => {
  const auth = await getCurrentUser();
  const userId = auth.success ? auth.data?.id : null;
  const viewer = auth.success ? auth.data : null;

  const pitch = await getPitchDetail(pitchId);

  if (!pitch) return { success: false, error: 'Pitch not found' };

  if (pitch.status === 'DRAFT' && pitch.authorId !== userId) {
    return { success: false, error: 'Pitch not found' };
  }

  if (pitch.status === 'ARCHIVED' && pitch.authorId !== userId) {
    return { success: false, error: 'Pitch not found' };
  }

  const mappedPitch: PitchDetail = toPitchDetail(pitch, viewer);
  return { success: true, data: mappedPitch };
  });
}

function buildPitchWhereClause(f: PitchFiltersInput): Record<string, unknown> {
  const where: Record<string, unknown> = { status: 'PUBLISHED' };
  if (f.stage) where.stage = f.stage;
  if (f.language) where.language = f.language;
  if (f.authorId) where.authorId = f.authorId;
  if (f.communityId) where.communityId = f.communityId;
  if (f.rdgTags?.length) {
    where.PitchRDGTag = { some: { RegenerativeGoal: { key: { in: f.rdgTags } } } };
  }
  if (f.location) where.location = { contains: f.location, mode: 'insensitive' };
  if (f.search) {
    where.OR = [
      { name: { contains: f.search, mode: 'insensitive' } },
      { summary: { contains: f.search, mode: 'insensitive' } },
    ];
  }
  return where;
}

export async function listPitchesAction(
  filters?: PitchFiltersInput,
): Promise<ApiResponse<PitchDetail[]>> {
  return runAction('listPitchesAction', async () => {
  const auth = await getCurrentUser();
  const viewer = auth.success ? auth.data : null;
  const parsed = filters ? pitchFiltersSchema.safeParse(filters) : null;
  if (parsed && !parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const where = parsed?.data ? buildPitchWhereClause(parsed.data) : { status: 'PUBLISHED' };

  const pitches = await prisma.pitch.findMany({
    where,
    select: PITCH_DETAIL_SELECT,
    orderBy: { publishedAt: 'desc' as const },
    take: 50,
  });

  const mappedPitches: PitchDetail[] = pitches.map(pitch => toPitchDetail(pitch, viewer));
  return { success: true, data: mappedPitches };
  });
}

export type RelatedPitch = {
  id: string;
  name: string;
  summary: string;
  location: string;
  stage: string;
  needsFunding: boolean;
  needsPartners: boolean;
  needsVolunteers: boolean;
  topicTags: string[];
  authorId: string;
  usePlatformMessaging: boolean;
};

const RELATED_PITCH_LIMIT = 10;

/**
 * Published pitches that share an RDG goal or a topic tag with the pitch being drafted.
 * Own pitches are excluded; only non-sensitive card fields are selected (no contact data).
 */
export async function findRelatedPitchesAction(
  input: RelatedPitchesInput,
): Promise<ApiResponse<RelatedPitch[]>> {
  return runAction('findRelatedPitchesAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };
  const parsed = relatedPitchesSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }
  const { rdgTags = [], topicTags = [] } = parsed.data;
  const matchers: Record<string, unknown>[] = [];
  if (rdgTags.length) matchers.push({ PitchRDGTag: { some: { RegenerativeGoal: { key: { in: rdgTags } } } } });
  if (topicTags.length) matchers.push({ topicTags: { hasSome: topicTags } });
  if (matchers.length === 0) return { success: true, data: [] };

  const pitches = await prisma.pitch.findMany({
    where: { status: 'PUBLISHED', authorId: { not: auth.data.id }, OR: matchers },
    select: {
      id: true,
      name: true,
      summary: true,
      location: true,
      stage: true,
      needsFunding: true,
      needsPartners: true,
      needsVolunteers: true,
      topicTags: true,
      authorId: true,
      usePlatformMessaging: true,
    },
    orderBy: { publishedAt: 'desc' as const },
    take: RELATED_PITCH_LIMIT,
  });
  return { success: true, data: pitches };
  });
}

export async function listMyPitchesAction(): Promise<ApiResponse<PitchDetail[]>> {
  return runAction('listMyPitchesAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const pitches = await prisma.pitch.findMany({
    where: { authorId: auth.data.id },
    take: 100,
    select: PITCH_DETAIL_SELECT,
    orderBy: { updatedAt: 'desc' as const },
  });

  const mappedPitches: PitchDetail[] = pitches.map(pitch => toPitchDetail(pitch, auth.data));
  return { success: true, data: mappedPitches };
  });
}

export async function endorsePitchAction(
  input: { pitchId: string; message?: string },
): Promise<ApiResponse<{ id: string }>> {
  return runAction('endorsePitchAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = endorsePitchSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const pitch = await prisma.pitch.findUnique({
    where: { id: parsed.data.pitchId },
    select: { id: true, status: true, authorId: true },
  });

  if (!pitch) return { success: false, error: 'Pitch not found' };
  if (pitch.status !== 'PUBLISHED') {
    return { success: false, error: 'Can only endorse published pitches' };
  }
  if (pitch.authorId === auth.data.id) {
    return { success: false, error: 'Cannot endorse your own pitch' };
  }

  const endorsement = await prisma.pitchEndorsement.upsert({
    where: {
      pitchId_endorserId: {
        pitchId: parsed.data.pitchId,
        endorserId: auth.data.id,
      },
    },
    update: { message: parsed.data.message },
    create: {
      pitchId: parsed.data.pitchId,
      endorserId: auth.data.id,
      message: parsed.data.message,
    },
    select: { id: true },
  });

  revalidateTag(pitchTag(parsed.data.pitchId), 'default');
  return { success: true, data: endorsement };
  });
}

export async function listRegenerativeGoalsAction(): Promise<
  ApiResponse<
    Array<{
      id: string;
      key: string;
      label: string;
      labelHu: string | null;
      category: string;
    }>
  >
> {
  return runAction('listRegenerativeGoalsAction', async () => {
  const rdgs = await prisma.regenerativeGoal.findMany({
  select: { id: true, key: true, label: true, labelHu: true, category: true },
  orderBy: [{ sortOrder: 'asc' }],
  take: 200,
});

  return { success: true, data: rdgs };
  });
}

export async function removeEndorsementAction(
  pitchId: string,
): Promise<ApiResponse<void>> {
  return runAction('removeEndorsementAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  await prisma.pitchEndorsement.delete({
    where: {
      pitchId_endorserId: {
        pitchId,
        endorserId: auth.data.id,
      },
    },
  });

  revalidateTag(pitchTag(pitchId), 'default');
  return { success: true, data: undefined };
  });
}
