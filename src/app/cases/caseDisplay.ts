/**
 * Known temporalClass vocabulary comes from the pitch flow
 * (src/lib/validations/pitch.ts `z.enum(['PROJECT', 'SEASONAL',
 * 'GENERATIONAL'])` and src/lib/cmap2.ts TEMPORAL_CLASS_PRESETS). The case
 * column itself is unconstrained text, so unknown values fall back to the
 * raw value. `place` is free-text user content and intentionally renders raw,
 * like title/summary/attribution.
 */
export function resolveTemporalClass(
  t: (key: string) => string,
  value: string,
): string {
  switch (value) {
    case 'PROJECT':
      return t('cases.temporalClass.PROJECT');
    case 'SEASONAL':
      return t('cases.temporalClass.SEASONAL');
    case 'GENERATIONAL':
      return t('cases.temporalClass.GENERATIONAL');
    default:
      return value;
  }
}
