'use client';

import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { VideoEmbed } from '@/components/ui/VideoEmbed';
import { PLATFORM_LABELS } from '@/lib/video-platforms';

/**
 * Editor-only view of the `videoEmbed` node. The stored HTML (renderHTML) is unchanged;
 * inside the composer the shared click-to-load renderer is used instead, so YouTube is
 * not contacted until the author clicks play (same as everywhere else in the app).
 */
export function VideoEmbedNodeView({ node }: Readonly<NodeViewProps>) {
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : '';
  const platform = typeof node.attrs.platform === 'string' ? node.attrs.platform : 'unknown';
  return (
    <NodeViewWrapper
      className="video-embed-block my-4"
      data-video-embed={src}
      data-platform={platform}
      data-drag-handle
      contentEditable={false}
    >
      {src ? <VideoEmbed embedUrl={src} title={PLATFORM_LABELS[platform] ?? platform} /> : null}
    </NodeViewWrapper>
  );
}
