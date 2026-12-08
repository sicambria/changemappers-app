import { ModerationStatus, type Prisma } from '@/lib/prisma';
import { canViewFeedPost, type FeedPostVisibilitySubject } from '@/lib/feed-visibility';
import { getCommunityRole } from '@/lib/permissions/community';
import { canModerateContent } from '@/lib/permissions/content';

// Single read/interaction gate for a feed post (AUDIT-20261103-022/023/024).
// Combines (1) the visibility flag, (2) community membership and (3) the
// moderation state so list, slug and every interaction boundary agree.

export interface FeedAccessViewer {
  id: string;
  isAdmin?: boolean | null;
  isModerator?: boolean | null;
}

export interface FeedAccessPost extends FeedPostVisibilitySubject {
  communityId?: string | null;
  status?: string | null;
}

// A community post is visible only to ACTIVE members/owner, regardless of its
// visibility flag; anonymous viewers only ever see community-less posts.
export async function isCommunityPostHiddenFromViewer(
  communityId: string | null | undefined,
  userId: string | null | undefined,
): Promise<boolean> {
  if (!communityId) return false;
  const role = userId ? await getCommunityRole(userId, communityId) : null;
  return !role;
}

// Non-APPROVED (HIDDEN / PENDING_REVIEW) posts are served only to their author
// and to admins/moderators.
function passesModerationGate(post: FeedAccessPost, viewer: FeedAccessViewer | null): boolean {
  if (post.status === ModerationStatus.APPROVED) return true;
  if (!viewer) return false;
  return post.authorId === viewer.id || canModerateContent(viewer);
}

export async function canViewerAccessFeedPost(
  post: FeedAccessPost,
  viewer: FeedAccessViewer | null,
): Promise<boolean> {
  if (!canViewFeedPost(post, viewer?.id)) return false;
  if (!passesModerationGate(post, viewer)) return false;
  return !(await isCommunityPostHiddenFromViewer(post.communityId, viewer?.id));
}

// Prisma predicate mirroring isCommunityPostHiddenFromViewer for list queries:
// community-less posts, or posts of a community the viewer owns / is an ACTIVE
// member of. Anonymous viewers get community-less posts only.
export function buildCommunityAudienceFilter(userId: string | null | undefined): Prisma.FeedPostWhereInput {
  if (!userId) return { communityId: null };
  return {
    OR: [
      { communityId: null },
      { community: { is: { ownerId: userId } } },
      { community: { is: { members: { some: { userId, status: 'ACTIVE' } } } } },
    ],
  };
}
