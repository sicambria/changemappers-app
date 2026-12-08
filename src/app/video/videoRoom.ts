const ROOM_PATTERN = /^[a-zA-Z0-9_-]{3,64}$/;

export function normalizeVideoRoomInput(value: string): string {
  return value.trim().replaceAll(/\s+/g, '-').replaceAll(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function isValidVideoRoomName(roomName: string): boolean {
  return ROOM_PATTERN.test(roomName);
}

/**
 * Maps stable video-room error codes (see VIDEO_ROOM_ERROR_CODES in
 * `@/app/actions/video`) to localized copy. Unknown codes fall back to the
 * generic prepare-room message so the UI never renders a raw code.
 */
export function resolveVideoRoomError(
  t: (key: string) => string,
  code: string | undefined,
): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return t('video.errors.unauthorized');
    case 'PARTNER_REQUIRED':
      return t('video.errors.partnerRequired');
    case 'SELF_CALL':
      return t('video.errors.selfCall');
    case 'CONNECTION_REQUIRED':
      return t('video.errors.connectionRequired');
    case 'BLOCKED':
      return t('video.errors.blocked');
    case 'PREPARE_FAILED':
    default:
      return t('video.errors.prepareRoom');
  }
}
