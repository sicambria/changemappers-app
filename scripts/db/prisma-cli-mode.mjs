import { assertPostgresUrl } from './postgres-url-policy.mjs';

/**
 * True only when the first positional (non-flag) argument after the prisma CLI
 * entry is `generate` (DR-002). `migrate dev --name generate` is NOT generate-mode.
 */
export function isPrismaGenerate(argv) {
  const first = (argv ?? []).slice(2).find((arg) => !String(arg).startsWith('-'));
  return first === 'generate';
}

/**
 * Datasource URL for prisma.config.ts. A set DATABASE_URL is always validated;
 * a missing one is allowed (undefined) only for `prisma generate`.
 */
export function resolveDatasourceUrl(env, argv) {
  const configured = env.DATABASE_URL;
  if (configured) return assertPostgresUrl(configured, 'DATABASE_URL').toString();
  if (isPrismaGenerate(argv)) return undefined;
  throw new Error('DATABASE_URL is required for Prisma CLI operations.');
}
