'use server';

import { logActionError } from '@/lib/action-logger';
import prisma, { AuditAction, FeedReactionType } from '@/lib/prisma';
import { revalidateTag } from 'next/cache';
import { getCurrentUserData } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { canViewerAccessFeedPost } from '@/lib/feed-post-access';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import {
  FEED_REACTION_LABELS,
  FEED_REACTION_TYPES,
  type FeedReactionGroup,
  type FeedReactionType as ClientFeedReactionType,
} from '@/lib/feed-reactions';

import type { ApiResponse } from '@/types/common';

// Upper bound for the per-type avatar window. Counts come from the exact
// groupBy aggregate regardless, so this only bounds the user-list read.
const MAX_REACTIONS_PER_TYPE = 100;

function parseReactionType(type: string): FeedReactionType {
  if (!FEED_REACTION_TYPES.includes(type as ClientFeedReactionType)) {
    throw new Error('Invalid reaction type');
  }
  return type as FeedReactionType;
}

export async function toggleFeedPostReactionAction(
  postId: string,
  type: string,
): Promise<ApiResponse<{ active: boolean; type: ClientFeedReactionType }>> {
  try {
    const userResult = await getCurrentUserData();
    if (!userResult.success || !userResult.data) {
      return { success: false, error: 'Unauthorized' };
    }
    const userId = userResult.data.user.id;
    const reactionType = parseReactionType(type);

    const post = await prisma.feedPost.findUnique({
      where: { id: postId, deletedAt: null },
      select: { id: true, slug: true, authorId: true, visibility: true, communityId: true, status: true },
    });

    if (!post || !(await canViewerAccessFeedPost(post, userResult.data?.user ?? null))) {
      return { success: false, error: 'Post not found' };
    }

    const existing = await prisma.feedPostReaction.findUnique({
      where: { postId_userId_type: { postId, userId, type: reactionType } },
      select: { id: true },
    });

    if (existing) {
      await prisma.feedPostReaction.delete({ where: { id: existing.id } });
      await createAuditLog({
        action: AuditAction.DELETE,
        entityType: 'FeedPostReaction',
        entityId: existing.id,
        userId,
      });
      revalidateTag(`post:${post.slug}`, 'default');
      return { success: true, data: { active: false, type: reactionType as ClientFeedReactionType } };
    }

    const reaction = await prisma.feedPostReaction.create({
      data: { postId, userId, type: reactionType },
      select: { id: true },
    });
    await createAuditLog({
      action: AuditAction.CREATE,
      entityType: 'FeedPostReaction',
      entityId: reaction.id,
      userId,
    });
    revalidateTag(`post:${post.slug}`, 'default');
    return { success: true, data: { active: true, type: reactionType as ClientFeedReactionType } };
  } catch (error) {
    logActionError('toggleFeedPostReactionAction', error);
    return { success: false, error: 'Failed to toggle reaction' };
  }
}

export async function toggleFeedCommentReactionAction(
  commentId: string,
  type: string,
): Promise<ApiResponse<{ active: boolean; type: ClientFeedReactionType }>> {
  try {
    const userResult = await getCurrentUserData();
    if (!userResult.success || !userResult.data) {
      return { success: false, error: 'Unauthorized' };
    }
    const userId = userResult.data.user.id;
    const reactionType = parseReactionType(type);

    const comment = await prisma.feedComment.findUnique({
      where: { id: commentId, deletedAt: null },
      select: {
        id: true,
        postId: true,
        post: { select: { id: true, authorId: true, visibility: true, communityId: true, status: true, slug: true, deletedAt: true } },
      },
    });

    if (!comment || comment.post.deletedAt || !(await canViewerAccessFeedPost(comment.post, userResult.data?.user ?? null))) {
      return { success: false, error: 'Comment not found' };
    }

    const existing = await prisma.feedCommentReaction.findUnique({
      where: { commentId_userId_type: { commentId, userId, type: reactionType } },
      select: { id: true },
    });

    if (existing) {
      await prisma.feedCommentReaction.delete({ where: { id: existing.id } });
      await createAuditLog({
        action: AuditAction.DELETE,
        entityType: 'FeedCommentReaction',
        entityId: existing.id,
        userId,
      });
      revalidateTag(`post:${comment.post.slug}`, 'default');
      return { success: true, data: { active: false, type: reactionType as ClientFeedReactionType } };
    }

    const reaction = await prisma.feedCommentReaction.create({
      data: { commentId, userId, type: reactionType },
      select: { id: true },
    });
    await createAuditLog({
      action: AuditAction.CREATE,
      entityType: 'FeedCommentReaction',
      entityId: reaction.id,
      userId,
    });
    revalidateTag(`post:${comment.post.slug}`, 'default');
    return { success: true, data: { active: true, type: reactionType as ClientFeedReactionType } };
  } catch (error) {
    logActionError('toggleFeedCommentReactionAction', error);
    return { success: false, error: 'Failed to toggle reaction' };
  }
}

export async function getFeedPostReactionDetailsAction(
  postId: string,
  limitPerType = 50,
): Promise<ApiResponse<{ groups: FeedReactionGroup[]; currentUserTypes: ClientFeedReactionType[] }>> {
  try {
    const userResult = await getCurrentUserData();
    const userId = userResult.success ? userResult.data?.user.id : null;

    const post = await prisma.feedPost.findUnique({
      where: { id: postId, deletedAt: null },
      select: { id: true, authorId: true, visibility: true, communityId: true, status: true },
    });

    if (!post || !(await canViewerAccessFeedPost(post, userResult.data?.user ?? null))) {
      return { success: false, error: 'Post not found' };
    }

    // Bounded per-type reads: counts come from a grouped aggregate so a dominant
    // reaction type cannot starve the others out of the display window.
    // limitPerType is caller-supplied: clamp to a sane integer window so a
    // negative, huge, or NaN value cannot reach the per-type `take`.
    const safeLimitPerType = Number.isInteger(limitPerType)
      ? Math.min(Math.max(limitPerType, 1), MAX_REACTIONS_PER_TYPE)
      : 50;
    const [countRows, typeRows, currentUserRows] = await Promise.all([
      prisma.feedPostReaction.groupBy({
        by: ['type'],
        where: { postId },
        _count: { _all: true },
      }),
      Promise.all(
        FEED_REACTION_TYPES.map((reactionType) =>
          prisma.feedPostReaction.findMany({
            where: { postId, type: reactionType },
            orderBy: { createdAt: 'desc' },
            take: safeLimitPerType,
            select: {
              type: true,
              userId: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  displayName: true,
                  profilePhoto: true,
                  federationSettings: true,
                },
              },
            },
          }),
        ),
      ),
      userId
        ? prisma.feedPostReaction.findMany({
            where: { postId, userId },
            take: FEED_REACTION_TYPES.length,
            select: { type: true },
          })
        : Promise.resolve([]),
    ]);

    const countByType = new Map(countRows.map((row) => [row.type, row._count._all]));

    const groups = FEED_REACTION_TYPES.map((reactionType, index) => ({
      type: reactionType,
      label: FEED_REACTION_LABELS[reactionType],
      count: countByType.get(reactionType) ?? 0,
      users: typeRows[index].map((reaction) => redactHiddenCardFields(reaction.user, userId)),
    }));

    return {
      success: true,
      data: {
        groups,
        currentUserTypes: currentUserRows.map(
          (reaction) => reaction.type as ClientFeedReactionType,
        ),
      },
    };
  } catch (error) {
    logActionError('getFeedPostReactionDetailsAction', error);
    return { success: false, error: 'Failed to get reactions' };
  }
}
