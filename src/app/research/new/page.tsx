import NewResearchClient from './NewResearchClient';
import { redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';

export default async function NewResearchPage() {
  const auth = await getCurrentUser();
  if (!auth.success) redirect('/login');
  const initiatives = await prisma.initiative.findMany({
    where: { researchMission: null, OR: [{ createdById: auth.data.id }, { roles: { some: { userId: auth.data.id, roleType: 'COORDINATOR', leftAt: null } } }] },
    orderBy: { updatedAt: 'desc' }, take: 100, select: { id: true, title: true },
  });
  return <NewResearchClient initiatives={initiatives} />;
}
