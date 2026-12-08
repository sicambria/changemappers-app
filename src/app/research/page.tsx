import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import ResearchIndexClient from './ResearchIndexClient';

export const dynamic = 'force-dynamic';

export default async function ResearchIndexPage() {
  const [publicMissions, owned] = await Promise.all([
    prisma.researchMission.findMany({ where: { publishedAt: { not: null }, publicSlug: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 50, select: { publicSlug: true, question: true, status: true } }),
    getCurrentUser().then((user) => user.success ? prisma.researchMission.findMany({ where: { initiative: { OR: [{ createdById: user.data.id }, { roles: { some: { userId: user.data.id, roleType: 'COORDINATOR', leftAt: null } } }] } }, orderBy: { updatedAt: 'desc' }, take: 50, select: { id: true, question: true, status: true, publishedAt: true } }) : []),
  ]);
  return <ResearchIndexClient owned={owned} publicMissions={publicMissions} />;
}
