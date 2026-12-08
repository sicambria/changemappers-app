import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/get-current-user';
import prisma from '@/lib/prisma';
import InvitationResponseClient from './InvitationResponseClient';

export const dynamic = 'force-dynamic';

export default async function ResearchInvitationPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  const auth = await getCurrentUser();
  if (!auth.success) redirect('/login');
  const invitation = await prisma.researchMembership.findUnique({
    where: { id },
    select: { userId: true, status: true, expiresAt: true, mission: { select: { question: true } } },
  });
  if (!invitation || invitation.userId !== auth.data.id) notFound();
  const expired = invitation.status !== 'INVITED' || (invitation.expiresAt !== null && invitation.expiresAt <= new Date());
  return <InvitationResponseClient membershipId={id} question={invitation.mission.question} expired={expired} />;
}
