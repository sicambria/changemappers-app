import prisma from '@/lib/prisma';

const WRITER_ROLES = ['OWNER', 'ADMIN', 'MODERATOR'] as const;

type SystemsCanvasClient = Pick<typeof prisma, 'systemsCanvas' | 'communityMember'>;

export async function getSystemsCanvasWriteAccess(canvasId: string, userId: string, client: SystemsCanvasClient = prisma) {
  const canvas = await client.systemsCanvas.findUnique({
    where: { id: canvasId },
    select: { id: true, status: true, createdById: true, communityId: true },
  });

  if (!canvas || canvas.status === 'ARCHIVED') return null;
  if (canvas.createdById === userId) return canvas;
  if (!canvas.communityId) return null;

  const membership = await client.communityMember.findFirst({
    where: { communityId: canvas.communityId, userId, status: 'ACTIVE', role: { in: [...WRITER_ROLES] } },
    select: { id: true },
  });
  return membership ? canvas : null;
}
