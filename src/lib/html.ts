export function escapeHtml(value: unknown): string {
  // Objects have no meaningful string form (`String(obj)` yields '[object Object]');
  // fall back to a JSON dump so an accidental object input is still debuggable
  // instead of silently rendering as '[object Object]'. Primitive behavior (string/
  // number/boolean/null/undefined) is unchanged from before.
  const stringValue = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
  return stringValue
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function escapeHtmlAttribute(value: unknown): string {
  return escapeHtml(value);
}
