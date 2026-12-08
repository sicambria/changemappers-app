import { ENTITY_IMAGE_URL_RE } from '@/lib/entity-image';
import { generatePlaceholderDataUrl, type PlaceholderKind } from '@/lib/placeholder-image';

/**
 * Returns a safe avatar URL for use inside a CSS `url()` / style value, or null.
 * Trusted forms: `data:image/…;base64,…`, `https://` URLs, and same-origin
 * `/api/entity-image/...` paths (AUDIT-20260613-012 — list payloads reference
 * the image route instead of embedding bytes).
 * Single-quotes in HTTPS URLs are percent-encoded to prevent CSS break-out.
 */
export function safeAvatarCssUrl(avatar: string | null | undefined): string | null {
    if (!avatar) return null;
    if (/^data:image\/(jpeg|jpg|png|gif|webp);base64,[\w+/=]+$/.test(avatar)) {
        return avatar;
    }
    if (ENTITY_IMAGE_URL_RE.test(avatar)) {
        return avatar;
    }
    try {
        const url = new URL(avatar);
        if (url.protocol === 'https:') return avatar.replaceAll("'", '%27');
    } catch { /* not a valid URL */ }
    return null;
}

/**
 * Like `safeAvatarCssUrl`, but never returns null.
 * When the stored image is absent or invalid, falls back to a deterministic
 * generated placeholder SVG derived from `seed` and `kind`.
 *
 * Use this at render sites (map markers, sidebars, list cards) where a blank
 * avatar/cover would appear broken. Do NOT use in list-payload actions —
 * those must remain byte-free (AUDIT-20260613-012).
 *
 * @param stored  - raw DB value (profilePhoto / coverImage); may be null.
 * @param seed    - stable entity identifier or name used to derive the placeholder.
 * @param kind    - 'avatar' (square) or 'cover' (wide banner).
 */
export function resolveAvatarCssUrl(
    stored: string | null | undefined,
    seed: string,
    kind: PlaceholderKind,
): string {
    return safeAvatarCssUrl(stored) ?? generatePlaceholderDataUrl(seed, kind);
}
