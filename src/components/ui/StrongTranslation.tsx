import React from 'react';

const STRONG_SEGMENT_PATTERN = /(<strong>[^<]*<\/strong>)/g;
const STRONG_EXACT_PATTERN = /^<strong>([^<]*)<\/strong>$/;

/**
 * Renders a translated string that contains `<strong>…</strong>` segments as
 * real bold elements instead of showing the literal tags. Only `<strong>` is
 * interpreted; any other text is rendered as plain text (never as HTML).
 */
export function StrongTranslation({ value }: Readonly<{ value: string }>) {
  return value.split(STRONG_SEGMENT_PATTERN).map((part, index) => {
        const match = STRONG_EXACT_PATTERN.exec(part);
        if (match) {
          return <strong key={`strong-${index}-${match[1]}`}>{match[1]}</strong>;
        }
        return <span key={`text-${index}-${part}`}>{part}</span>;
      });
}
