// Locale → CoachMe support-resource region mapping (roadmap slug
// `coachme-support-region-and-crisis-phrases`, Pareto scope, HU fallback meanwhile).
// Only regions with seeded `CoachMeSupportResource` rows are addressable; everything
// else falls back to HU so users always see real resources instead of an empty panel.

export const SUPPORT_REGION_FALLBACK = 'HU' as const;

const LOCALE_SUPPORT_REGION: Record<string, string> = {
  hu: 'HU',
  es: 'ES',
};

/** Resolve a support region (e.g. 'HU') from an i18n locale (e.g. 'es-ES'). */
export function supportRegionForLocale(locale: string | undefined | null): string {
  if (!locale) return SUPPORT_REGION_FALLBACK;
  const base = locale.toLowerCase().split('-')[0];
  return LOCALE_SUPPORT_REGION[base] ?? SUPPORT_REGION_FALLBACK;
}
