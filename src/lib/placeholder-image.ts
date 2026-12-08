/**
 * Deterministic placeholder image generation.
 *
 * Returns a `data:image/svg+xml;base64,…` data-URL from a seed string and
 * a kind hint. Same seed + kind always produces the same output — no
 * randomness, no I/O. Safe to store in DB image columns (the entity-image
 * route's `decodeStoredImage` decodes `image/svg+xml`).
 *
 * Typical use: assign to `profilePhoto`/`coverImage` in demo seed so demo
 * content looks populated. At render time, use `resolveAvatarCssUrl`
 * (safe-avatar-url.ts) for a null-fallback wrapper.
 */

import { escapeHtml } from '@/lib/html';

export type PlaceholderKind = 'avatar' | 'cover';

/** Stable, small djb2-style hash — no crypto dependency. */
function hashSeed(seed: string): number {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) + h) ^ seed.charCodeAt(i); // NOSONAR(S7758) — codePointAt differs for non-BMP seeds; hash output is stored in DB columns, must stay byte-stable
    h = Math.trunc(h); // keep as int32
  }
  return Math.abs(h);
}

/** Derives a hue (0–359) and a lightness offset from the hash. */
function deriveColor(hash: number): { hue: number; lightness: number } {
  const hue = hash % 360;
  const lightness = 40 + (hash % 20); // 40–59 — readable text on white
  return { hue, lightness };
}

/** Extracts 1–2 display characters from the seed (first word initial[s]). */
function initials(seed: string): string {
  const parts = seed.trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Returns viewBox dimensions and font size for each kind. */
function dimensions(kind: PlaceholderKind): {
  width: number;
  height: number;
  fontSize: number;
} {
  if (kind === 'cover') return { width: 800, height: 300, fontSize: 80 };
  return { width: 120, height: 120, fontSize: 48 };
}

/** Builds the SVG markup string. */
function buildSvg(seed: string, kind: PlaceholderKind): string {
  const hash = hashSeed(seed);
  const { hue, lightness } = deriveColor(hash);
  const { width, height, fontSize } = dimensions(kind);
  const cx = width / 2;
  const cy = height / 2;
  // XML-escape the label (AUDIT-20261019-049): initials derive from a
  // user-controlled seed and are interpolated into SVG markup that is stored
  // and served as an image/svg+xml document. escapeHtml covers & < > " ',
  // which is sufficient inside an SVG text node.
  const label = escapeHtml(initials(seed));
  const bg1 = `hsl(${hue},60%,${lightness}%)`;
  const bg2 = `hsl(${(hue + 30) % 360},55%,${lightness - 10}%)`;
  const textColor = '#ffffff';
  const gradId = `g${hash.toString(36)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">` +
    `<stop offset="0%" stop-color="${bg1}"/>` +
    `<stop offset="100%" stop-color="${bg2}"/>` +
    `</linearGradient></defs>` +
    `<rect width="${width}" height="${height}" fill="url(#${gradId})"/>` +
    `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="system-ui,sans-serif" font-size="${fontSize}" ` +
    `font-weight="600" fill="${textColor}">${label}</text>` +
    `</svg>`
  );
}

/**
 * Returns a deterministic `data:image/svg+xml;base64,…` data-URL.
 * Suitable for storage in `profilePhoto` / `coverImage` DB columns.
 */
export function generatePlaceholderDataUrl(
  seed: string,
  kind: PlaceholderKind,
): string {
  const svg = buildSvg(seed, kind);
  const b64 =
    typeof Buffer === 'undefined'
      ? btoa(unescape(encodeURIComponent(svg))) // NOSONAR(S1874) — unescape(encodeURIComponent(x)) is the canonical browser shim for btoa+Unicode; decodeURIComponent is not equivalent (would fail on multi-byte chars)
      : Buffer.from(svg, 'utf8').toString('base64');
  return `data:image/svg+xml;base64,${b64}`;
}
