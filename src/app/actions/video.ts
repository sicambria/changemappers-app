'use server';

import { logActionError } from '@/lib/action-logger';
import { logger } from '@/lib/logger';
import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import type { ApiResponse } from '@/types/common';

interface VideoRoomResult {
  roomName: string;
}

const VIDEO_ROOM_ERROR_CODES = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  PARTNER_REQUIRED: 'PARTNER_REQUIRED',
  SELF_CALL: 'SELF_CALL',
  CONNECTION_REQUIRED: 'CONNECTION_REQUIRED',
  BLOCKED: 'BLOCKED',
  PREPARE_FAILED: 'PREPARE_FAILED',
} as const;

const ROOM_PREFIX = 'changemappers-video';

// Lazily-generated, process-local fallback secret. Only used outside production
// when VIDEO_ROOM_HMAC_SECRET is not configured, so room names stay pseudonymized
// without reusing JWT_SECRET (key separation - see AUDIT-20260612-013).
let devFallbackVideoRoomSecret: string | null = null;

function getVideoRoomSecret(): string {
  const configured = process.env.VIDEO_ROOM_HMAC_SECRET;
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('VIDEO_ROOM_HMAC_SECRET must be set in production for video room name derivation');
  }

  if (!devFallbackVideoRoomSecret) {
    devFallbackVideoRoomSecret = crypto.randomBytes(32).toString('hex');
    // Skip the fallback warning under test runners: setup.ts pins a dummy secret,
    // so reaching here in tests means the env was deliberately cleared.
    if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
      logger.warn({ msg: 'VIDEO_ROOM_HMAC_SECRET is not set — using a random per-process secret for video room name derivation. Set VIDEO_ROOM_HMAC_SECRET for stable room names across restarts.' });
    }
  }
  return devFallbackVideoRoomSecret;
}

function buildPartnerRoomName(userId: string, partnerId: string): string {
  const participantPair = [userId, partnerId].sort((a, b) => a.localeCompare(b)).join(':');
  const digest = crypto
    .createHmac('sha256', getVideoRoomSecret())
    .update(participantPair)
    .digest('base64url')
    .slice(0, 32);

  return `${ROOM_PREFIX}-${digest}`;
}

export async function getVideoRoomForPartnerAction(partnerId: string): Promise<ApiResponse<VideoRoomResult>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: VIDEO_ROOM_ERROR_CODES.UNAUTHORIZED };
    }

    const userId = currentUser.data.user.id;
    const normalizedPartnerId = partnerId.trim();

    if (!normalizedPartnerId) {
      return { success: false, error: VIDEO_ROOM_ERROR_CODES.PARTNER_REQUIRED };
    }

    if (userId === normalizedPartnerId) {
      return { success: false, error: VIDEO_ROOM_ERROR_CODES.SELF_CALL };
    }

    const rows = await prisma.connection.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: normalizedPartnerId },
          { senderId: normalizedPartnerId, receiverId: userId },
        ],
      },
      select: { id: true, status: true, senderId: true },
      take: 2,
    });

    // A block in either direction refuses the room; only the person who placed it is told.
    const blocks = rows.filter((row) => row.status === 'BLOCKED');
    if (blocks.some((row) => row.senderId === userId)) {
      return { success: false, error: VIDEO_ROOM_ERROR_CODES.BLOCKED };
    }

    if (blocks.length > 0 || !rows.some((row) => row.status === 'ACCEPTED')) {
      return { success: false, error: VIDEO_ROOM_ERROR_CODES.CONNECTION_REQUIRED };
    }

    return {
      success: true,
      data: { roomName: buildPartnerRoomName(userId, normalizedPartnerId) },
    };
  } catch (error) {
    logActionError('Video room action error', error);
    return { success: false, error: VIDEO_ROOM_ERROR_CODES.PREPARE_FAILED };
  }
}
