'use client';

import { useMemo } from 'react';
import { getPlatformFromEmbedUrl } from '@/lib/video-platforms';
import { safeExternalHref } from '@/lib/url-safety';
import { YouTubeEmbed } from './YouTubeEmbed';

interface VideoEmbedProps {
  /** Ready-to-use embed URL (e.g. from detectVideoUrl().embedUrl or getEmbedUrl()). */
  embedUrl: string;
  title?: string;
  aspectRatio?: '16/9' | '4/3' | '1/1';
}

/**
 * Shared video embed renderer for all platforms supported by `video-platforms.ts`
 * (YouTube, Vimeo, Dailymotion, Wistia, Odysee, Internet Archive, PeerTube, Wikimedia).
 *
 * Reuses the existing YouTubeEmbed (lazy thumbnail) for YouTube and falls back to a
 * native <video> for Wikimedia raw media; everything else renders in a sandboxed iframe.
 * Used by both the feed and course lessons to avoid duplicating embed logic.
 */
export function VideoEmbed({
  embedUrl,
  title = 'Embedded video',
  aspectRatio = '16/9',
}: Readonly<VideoEmbedProps>) {
  const platform = useMemo(() => getPlatformFromEmbedUrl(embedUrl), [embedUrl]);
  const safeSrc = safeExternalHref(embedUrl);

  let paddingBottom = '100%';
  if (aspectRatio === '16/9') {
    paddingBottom = '56.25%';
  } else if (aspectRatio === '4/3') {
    paddingBottom = '75%';
  }

  if (platform === 'youtube') {
    const videoId = embedUrl.split('/').pop()?.split('?')[0] ?? '';
    if (!videoId) return null;
    return <YouTubeEmbed videoId={videoId} title={title} aspectRatio={aspectRatio} />;
  }

  if (platform === 'wikimedia') {
    return (
      <div className="rounded-lg overflow-hidden bg-black">
        <video // NOSONAR(S4084) — no caption track exists for arbitrary user-linked Wikimedia video URLs
          controls className="w-full max-h-[360px]" preload="metadata">
          <source src={embedUrl} />
          {safeSrc && (
            <a
              href={safeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-500 underline p-4 block"
            >
              {title}
            </a>
          )}
        </video>
      </div>
    );
  }

  if (!safeSrc) return null;

  return (
    <div
      className="relative w-full rounded-lg overflow-hidden bg-black"
      style={{ paddingBottom }}
    >
      <iframe
        title={title}
        src={safeSrc}
        className="absolute inset-0 w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
}
