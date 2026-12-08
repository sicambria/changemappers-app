export const LEGAL_VERSIONS = {
  terms: '2026-12-03',
  privacy: '2026-12-03',
  communityAgreements: '2026-05-20',
  charter: '2026-12-06',
} as const;

export type LegalVersionKey = keyof typeof LEGAL_VERSIONS;
