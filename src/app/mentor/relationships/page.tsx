import { getMyMentoringRelationshipsAction } from '@/app/actions/mentoring';
import ConnectingInvite from '@/components/features/learn/ConnectingInvite';
import MyMentoringRelationshipsClient from './MyMentoringRelationshipsClient';

export default async function MyMentoringRelationshipsPage() {
  const relationships = await getMyMentoringRelationshipsAction();

  return (
    <>
      <div className="mx-auto max-w-4xl px-4">
        <ConnectingInvite surface="mentor-match" />
      </div>
      <MyMentoringRelationshipsClient relationships={relationships} />
    </>
  );
}
