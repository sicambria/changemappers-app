/**
 * Keep only the keys the caller actually sent in `input`, after validation.
 *
 * Edit actions validate a raw request param with `<schema>.partial().safeParse(input)`,
 * but Zod re-injects schema `.default()` values for keys the caller omitted — so writing
 * the full `parsed.data` on a partial edit would silently reset defaulted fields. This
 * intersects the validated data with the keys actually present in `input`, keeping the
 * edit truly partial while still dropping any unknown/malicious key (already stripped by
 * validation). See docs/errors/2026-07/20260706-server-action-mass-assignment-raw-input.md.
 */
export function pickProvidedKeys<T extends object>(parsed: T, input: unknown): Partial<T> {
  const sent = new Set(Object.keys((input as Record<string, unknown>) ?? {}));
  return Object.fromEntries(
    Object.entries(parsed).filter(([key]) => sent.has(key)),
  ) as Partial<T>;
}
