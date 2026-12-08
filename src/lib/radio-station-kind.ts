// Browser-safe helpers for the RadioStation `kind` discriminator.
// Used by the admin action (validation) and the player/admin UI (rendering).
// Routes the enum through `@/lib/prisma-shared` so 'use client' modules never
// reach the Prisma client directly (see client/server boundary guardrail).
import { RadioStationKind } from '@/lib/prisma-shared';

export const RADIO_STATION_KINDS = [
  RadioStationKind.STREAM,
  RadioStationKind.SOUNDCLOUD,
  RadioStationKind.LOCAL,
] as const;

export function isRadioStationKind(value: unknown): value is RadioStationKind {
  return (RADIO_STATION_KINDS as readonly unknown[]).includes(value);
}

/**
 * Validate the `url` for a given station kind. Returns an i18n-ready error key
 * string when invalid, or `null` when the (trimmed) url is acceptable.
 * - STREAM: any http(s) URL.
 * - SOUNDCLOUD: an http(s) URL on a soundcloud.com host (incl. api/w subdomains).
 * - LOCAL: a root-relative path under `/music/` (no scheme, no traversal).
 */
export function validateRadioStationUrl(kind: RadioStationKind, rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return 'radioStations.errors.urlRequired';

  if (kind === RadioStationKind.LOCAL) {
    return url.startsWith('/music/') && !url.includes('..') ? null : 'radioStations.errors.localPath';
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'radioStations.errors.invalidUrl';
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return 'radioStations.errors.invalidUrl';
  }

  if (kind === RadioStationKind.SOUNDCLOUD && !/(?:^|\.)soundcloud\.com$/.test(parsed.hostname.toLowerCase())) {
    return 'radioStations.errors.soundcloudHost';
  }

  return null;
}

/**
 * Derive the SoundCloud player iframe `src` for a station. Prefers an explicit
 * `embedUrl` — but ONLY when it points at the SoundCloud player host itself
 * (`https://w.soundcloud.com`, the host the derived path below builds). Any
 * other override (evil host, bare `soundcloud.com` which serves no player
 * iframe, `javascript:`, malformed) is dropped in favor of the derived `url`
 * wrap; the override never renders verbatim. Pure/deterministic — performs no
 * network calls. The writer is the admin action (admin trust boundary); this
 * render-side allowlist holds regardless of what is stored.
 */
export function soundCloudEmbedSrc(url: string, embedUrl?: string | null): string | null {
  const override = embedUrl?.trim();
  if (override) {
    try {
      const parsed = new URL(override);
      if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'w.soundcloud.com') {
        return override;
      }
    } catch {
      // Malformed override — fall through to the derived src.
    }
  }
  const trimmed = url.trim();
  if (!trimmed) return null;
  return `https://w.soundcloud.com/player/?url=${encodeURIComponent(trimmed)}&auto_play=true&show_artwork=false`;
}
