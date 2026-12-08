// Server-only energy-canvas permission helpers (a sibling of `permissions/board.ts`),
// imported by the energy `'use server'` actions (entity/export/relation), which always
// pass the *authenticated* caller's id (`auth.data.id`). These MUST live outside
// `src/app/actions/` — as `'use server'` exports, `getEnergyCanvas*Access(canvasId, userId)`
// would be directly client-invocable RPC endpoints with a caller-supplied `userId`,
// a confused-deputy IDOR (an attacker could probe canvas access as any user).
// AUDIT: reviewmax authz Phase 2 (§9 reviewmax-pitch-tasks-2026-07-06-residue).
import prisma from '@/lib/prisma';

const ACTIVE_MEMBER_STATUS = 'ACTIVE';
const COMMUNITY_CANVAS_WRITER_ROLES = new Set(['OWNER', 'ADMIN', 'MODERATOR']);

type EnergyCanvasAccessRecord = {
  id: string;
  createdById: string;
  privacy: string;
  communityId: string | null;
};

async function getActiveMembership(communityId: string, userId: string) {
  const membership = await prisma.communityMember.findUnique({
    where: {
      communityId_userId: {
        communityId,
        userId,
      },
    },
    select: { role: true, status: true },
  });

  if (membership?.status !== ACTIVE_MEMBER_STATUS) {
    return null;
  }

  return membership;
}

function isOwner(canvas: EnergyCanvasAccessRecord, userId: string) {
  return canvas.createdById === userId;
}

export async function getEnergyCanvasReadAccess(canvasId: string, userId: string) {
  const canvas = await prisma.energyCanvas.findUnique({
    where: { id: canvasId, deletedAt: null },
    select: { id: true, createdById: true, privacy: true, communityId: true },
  });

  if (!canvas) return null;
  if (isOwner(canvas, userId)) return canvas;
  if (canvas.privacy === 'PUBLIC') return canvas;

  if (canvas.privacy === 'MY_COMMUNITY' && canvas.communityId) {
    const membership = await getActiveMembership(canvas.communityId, userId);
    if (membership) return canvas;
  }

  return null;
}

export async function getEnergyCanvasWriteAccess(canvasId: string, userId: string) {
  const canvas = await prisma.energyCanvas.findUnique({
    where: { id: canvasId, deletedAt: null },
    select: { id: true, createdById: true, privacy: true, communityId: true },
  });

  if (!canvas) return null;
  if (isOwner(canvas, userId)) return canvas;

  if (canvas.privacy === 'MY_COMMUNITY' && canvas.communityId) {
    const membership = await getActiveMembership(canvas.communityId, userId);
    if (membership && COMMUNITY_CANVAS_WRITER_ROLES.has(membership.role)) {
      return canvas;
    }
  }

  return null;
}
