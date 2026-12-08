import sanitizeHtml from 'sanitize-html';

/**
 * Allow-list for course-lesson rich text (Tiptap / feed-editor output).
 * Render-time control for the lesson page raw-HTML injection site:
 * stored lesson content is author-supplied HTML with no write-path
 * sanitization, so it must be scrubbed at render. Mirrors the feed-post
 * allow-list (`src/app/actions/feed/post.ts`) extended with headings,
 * images, tables, and the feed-editor video-embed / mention nodes.
 * Deliberate: http: links/images and inline style (e.g. Tiptap text-align)
 * are stripped for feed-post consistency; relaxing either needs an
 * app-owner decision, not a drive-by.
 */
const ALLOWED_LESSON_TAGS = [
  'p', 'br', 'strong', 'em', 'b', 'i', 'u', 's', 'strike',
  'h1', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li',
  'a', 'img',
  'blockquote', 'pre', 'code',
  'span', 'div',
  'hr',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

const ALLOWED_LESSON_ATTRIBUTES: sanitizeHtml.IOptions['allowedAttributes'] = {
  a: ['href', 'title', 'target', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height'],
  span: ['class', 'data-id', 'data-label', 'data-type'],
  div: ['class', 'data-video-embed', 'data-platform'],
  th: ['colspan', 'rowspan'],
  td: ['colspan', 'rowspan'],
  '*': ['class'],
};

function mergeSafeRel(value: string | undefined): string {
  const rel = new Set((value || '').split(/\s+/).filter(Boolean));
  rel.add('noopener');
  rel.add('noreferrer');
  return Array.from(rel).join(' ');
}

/** Scrub author-supplied lesson HTML for safe raw-HTML render. */
export function sanitizeLessonContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_LESSON_TAGS,
    allowedAttributes: ALLOWED_LESSON_ATTRIBUTES,
    // Disallowed tags (script/style/iframe/form/…) are discarded; the
    // default nonTextTags (script, style, textarea, option, xmp) also
    // drops their contents. NOTE: sanitize-html string transform values
    // *rename* the tag (simpleTransform) — never use e.g. `script:
    // 'remove'` (it would emit `<remove>` and keep the payload text).
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, rel: mergeSafeRel(attribs.rel) },
      }),
    },
    allowedSchemes: ['https', 'mailto'],
  });
}
