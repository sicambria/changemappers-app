import { Prisma } from '@/lib/prisma';

/**
 * Database predicate for members whose changemaker level is exposed, mirroring
 * `showChangemakerLevel` in `normalizeFediverseSettings`: a member hides the level only
 * when `federationSettings.publicProfile.showChangemakerLevel` is the JSON boolean `false`;
 * missing settings, a missing `publicProfile`, a missing flag or a non-boolean flag fall back
 * to the default (shown).
 *
 * A plain `NOT (path = false)` is wrong here: Postgres evaluates a missing JSON path to NULL,
 * so the negation drops exactly the default members. The OR below lists both cases instead:
 * - flag path is SQL NULL or JSON null (covers null/absent settings, settings without
 *   `publicProfile`, `publicProfile` without the flag, non-object parents), and
 * - flag path holds any value other than `false`.
 *
 * Built lazily so modules that mock `@/lib/prisma` without the `Prisma` namespace do not
 * crash at import time. Verified against Postgres in
 * `src/__tests__/integration/user-directory-level-filter.integration.test.ts`.
 */
export function getLevelExposedWhereInput(): Prisma.UserWhereInput {
  const path = ['publicProfile', 'showChangemakerLevel'];
  return {
    OR: [
      { federationSettings: { path, equals: Prisma.AnyNull } },
      { federationSettings: { path, not: false } },
    ],
  };
}
