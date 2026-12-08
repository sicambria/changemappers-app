import { notFound } from 'next/navigation';
import { getPublicResearchMission } from '@/lib/research/public-data';
import PublicResearchClient from './PublicResearchClient';

export const dynamic = 'force-dynamic';

export default async function PublicResearchPage({ params }: Readonly<{ params: Promise<{ slug: string }> }>) {
  const { slug } = await params;
  const mission = await getPublicResearchMission(slug);
  if (!mission) notFound();
  return <PublicResearchClient mission={mission} />;
}
