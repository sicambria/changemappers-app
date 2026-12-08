#!/usr/bin/env node
/**
 * @description Repeatable profile-separated PostgreSQL bootstrap with database-scoped identity and phase checkpoints.
 * @usage npm run db:bootstrap -- --profile=dev|ci|production
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { parse as parseDotenv } from 'dotenv';
import { assertDedicatedShadowName, deployMigrations } from './migration-preflight.mjs';
import { assertPublicSchemaUrl, createPgConnectionConfig } from './postgres-url-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const profileNames = new Set(['dev', 'ci', 'production']);
const quoteIdent = (value) => `"${String(value).replaceAll('"', '""')}"`;

function readEnv() {
  const envPath = path.join(root, '.env');
  return { ...(fs.existsSync(envPath) ? parseDotenv(fs.readFileSync(envPath)) : {}), ...process.env };
}

function parseProfile(argv) {
  const arg = argv.find((value) => value.startsWith('--profile='));
  const index = argv.indexOf('--profile');
  const profile = arg?.slice('--profile='.length) ?? (index >= 0 ? argv[index + 1] : undefined);
  if (!profile || !profileNames.has(profile)) throw new Error('Usage: npm run db:bootstrap -- --profile=dev|ci|production');
  return profile;
}

export function bootstrapArtifactFingerprint(repoRoot = root) {
  const migrationsRoot = path.join(repoRoot, 'prisma', 'migrations');
  const fixedFiles = [
    'scripts/db/bootstrap-manifest.json',
    'scripts/db/bootstrap.mjs',
    'scripts/db/postgres-url-policy.mjs',
    'scripts/db/migration-preflight.mjs',
    'scripts/db/baseline.mjs',
    'prisma/schema.prisma',
    'prisma/seed.ts',
    'prisma.config.ts',
    'package.json',
    'package-lock.json',
    'src/lib/legal-versions.ts',
    'src/lib/taxonomy/index.ts',
    'prisma/migrations/migration_lock.toml',
  ];
  const migrationFiles = fs.readdirSync(migrationsRoot)
    .filter((name) => fs.statSync(path.join(migrationsRoot, name)).isDirectory())
    .sort((left, right) => left.localeCompare(right))
    .map((name) => `prisma/migrations/${name}/migration.sql`);
  const artifacts = [...fixedFiles, ...migrationFiles].map((relativePath) => ({
    path: relativePath,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(repoRoot, relativePath))).digest('hex'),
  }));
  return crypto.createHash('sha256').update(JSON.stringify(artifacts)).digest('hex');
}

export function validateProfile(profile, env, databaseName, hostname) {
  if (profile === 'production' && env.NODE_ENV !== 'production') throw new Error('production profile requires NODE_ENV=production.');
  if (profile !== 'production' && env.NODE_ENV === 'production') throw new Error(`NODE_ENV=production cannot use the ${profile} seed profile.`);
  // Local PostgreSQL hosts: loopback, the local Compose `db` service, and the
  // dockerized-CI `ci-postgres` service (same compose-network class as `db`;
  // see docs/errors/2026-11/20261119-docker-ci-shadow-gate.md).
  if (profile !== 'production' && !['localhost', '127.0.0.1', '::1', 'db', 'ci-postgres'].includes(hostname)) {
    throw new Error(`${profile} profile is restricted to loopback or the local Compose db host.`);
  }
  if (profile === 'ci') {
    if (env.CI_E2E !== '1') throw new Error('ci profile requires CI_E2E=1.');
    if (!/^(changemappers_e2e|changemappers_integration)(_|$)/u.test(databaseName)) {
      throw new Error('ci profile is restricted to changemappers_e2e* or changemappers_integration* databases.');
    }
  }
  if (profile === 'production' && (env.CI_E2E === '1' || env.SEED_E2E_USER === 'true' || env.SEED_DEV_SAMPLE_USERS === 'true')) {
    throw new Error('production profile refuses CI/E2E and development fixtures.');
  }
  if (profile === 'production' && !env.SEED_CMAP_ADMIN_PASSWORD?.trim()) {
    throw new Error('production profile requires a non-empty SEED_CMAP_ADMIN_PASSWORD before database access.');
  }
}

async function readIdentity(databaseUrl) {
  const client = new Client({ ...createPgConnectionConfig(databaseUrl), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await client.connect();
  try {
    const result = await client.query(`SELECT current_database() AS database, inet_server_addr()::text AS server_address, inet_server_port() AS server_port,
      current_setting('app.database_uuid', true) AS database_uuid,
      current_setting('app.database_target_class', true) AS target_class,
      current_setting('app.bootstrap_manifest_sha256', true) AS manifest_sha256,
      current_setting('app.bootstrap_phase', true) AS phase`);
    return result.rows[0];
  } finally {
    await client.end();
  }
}

async function setDatabaseSettings(databaseUrl, databaseName, settings) {
  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = '/postgres';
  const client = new Client({ ...createPgConnectionConfig(adminUrl.toString(), 'PostgreSQL admin URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await client.connect();
  try {
    for (const [key, value] of Object.entries(settings)) {
      const literal = `'${String(value).replaceAll("'", "''")}'`;
      await client.query(`ALTER DATABASE ${quoteIdent(databaseName)} SET ${key} = ${literal}`);
    }
  } finally {
    await client.end();
  }
}

async function provisionShadowDatabase(shadowUrl, targetDatabaseName) {
  if (!shadowUrl) throw new Error('Set SHADOW_DATABASE_URL to a dedicated database before bootstrap.');
  const shadowTarget = new URL(shadowUrl);
  const shadowDatabaseName = decodeURIComponent(shadowTarget.pathname.slice(1));
  if (!shadowDatabaseName || shadowDatabaseName === targetDatabaseName) {
    throw new Error('SHADOW_DATABASE_URL must name a database distinct from the migration target.');
  }

  const adminUrl = new URL(shadowUrl);
  adminUrl.pathname = '/postgres';
  const adminClient = new Client({ ...createPgConnectionConfig(adminUrl.toString(), 'PostgreSQL admin URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await adminClient.connect();
  try {
    const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [shadowDatabaseName]);
    if (exists.rowCount === 0) await adminClient.query(`CREATE DATABASE ${quoteIdent(shadowDatabaseName)}`);
  } finally {
    await adminClient.end();
  }

  const shadowClient = new Client({ ...createPgConnectionConfig(shadowUrl, 'SHADOW_DATABASE_URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await shadowClient.connect();
  let shadowIdentity;
  try {
    const result = await shadowClient.query(`SELECT current_database() AS database,
      current_setting('app.database_uuid', true) AS database_uuid,
      current_setting('app.database_target_class', true) AS target_class,
      (SELECT count(*)::int FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations') AS table_count,
      to_regclass('public._prisma_migrations') IS NOT NULL AS has_ledger`);
    shadowIdentity = result.rows[0];
  } finally {
    await shadowClient.end();
  }

  if (shadowIdentity.database !== shadowDatabaseName) throw new Error('SHADOW_DATABASE_URL resolved to an unexpected database.');
  if (shadowIdentity.target_class && shadowIdentity.target_class !== 'shadow') {
    throw new Error(`Shadow target class is ${shadowIdentity.target_class}; refusing to use it for migration reconstruction.`);
  }
  if (!shadowIdentity.database_uuid && (shadowIdentity.table_count > 0 || shadowIdentity.has_ledger)) {
    throw new Error('Existing shadow database is non-empty and unstamped; inspect it and explicitly mark it before use.');
  }

  const shadowUuid = shadowIdentity.database_uuid || crypto.randomUUID();
  await setDatabaseSettings(shadowUrl, shadowDatabaseName, {
    'app.database_uuid': shadowUuid,
    'app.database_target_class': 'shadow',
    'app.bootstrap_phase': 'shadow-ready',
  });
  const verifiedShadow = await readIdentity(shadowUrl);
  if (verifiedShadow.database !== shadowDatabaseName || verifiedShadow.database_uuid !== shadowUuid || verifiedShadow.target_class !== 'shadow') {
    throw new Error('Shadow database identity could not be verified after provisioning.');
  }
  return { database: shadowDatabaseName, databaseUuid: shadowUuid };
}

async function grantApplicationRole(migrationUrl, appUrl, databaseName, ownerRole) {
  const appClient = new Client({ ...createPgConnectionConfig(appUrl, 'DATABASE_URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await appClient.connect();
  let appRole;
  try {
    const result = await appClient.query('SELECT current_database() AS database, current_user AS role');
    if (result.rows[0].database !== databaseName) throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL resolve to different databases.');
    appRole = result.rows[0].role;
  } finally {
    await appClient.end();
  }
  if (appRole === ownerRole) return { appRole, grantsApplied: false };

  const ownerClient = new Client({ ...createPgConnectionConfig(migrationUrl, 'MIGRATION_DATABASE_URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await ownerClient.connect();
  try {
    const roleExists = await ownerClient.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [appRole]);
    if (roleExists.rowCount !== 1) throw new Error(`Configured app role ${appRole} does not exist.`);
    await ownerClient.query(`GRANT CONNECT ON DATABASE ${quoteIdent(databaseName)} TO ${quoteIdent(appRole)}`);
    await ownerClient.query(`GRANT USAGE ON SCHEMA public TO ${quoteIdent(appRole)}`);
    await ownerClient.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quoteIdent(appRole)}`);
    await ownerClient.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quoteIdent(appRole)}`);
    await ownerClient.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quoteIdent(ownerRole)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${quoteIdent(appRole)}`);
    await ownerClient.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quoteIdent(ownerRole)} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${quoteIdent(appRole)}`);
  } finally {
    await ownerClient.end();
  }
  return { appRole, grantsApplied: true };
}

function runSeed(profile, env) {
  const args = [path.join(root, 'node_modules', 'prisma', 'build', 'index.js'), 'db', 'seed'];
  if (profile === 'production') args.push('--', '--force');
  const localBinPath = path.join(root, 'node_modules', '.bin');
  const pathValue = [localBinPath, env.PATH].filter(Boolean).join(path.delimiter);
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...env, PATH: pathValue, DB_BOOTSTRAP_PROFILE: profile, ...(profile === 'ci' ? { CI_E2E: '1' } : {}) },
    encoding: 'utf8',
    windowsHide: true,
  });
  let output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  for (const key of ['DATABASE_URL', 'MIGRATION_DATABASE_URL']) if (env[key]) output = output.replaceAll(env[key], '[redacted database URL]');
  if (output.trim()) process.stdout.write(output);
  if (result.status !== 0) throw new Error(`Prisma seed failed with exit ${result.status ?? 1}.`);
}

export async function bootstrap({
  profile,
  env = readEnv(),
  deployMigrationsFn = deployMigrations,
  readIdentityFn = readIdentity,
  setDatabaseSettingsFn = setDatabaseSettings,
  provisionShadowDatabaseFn = provisionShadowDatabase,
  grantApplicationRoleFn = grantApplicationRole,
  runSeedFn = runSeed,
  fingerprintFn = bootstrapArtifactFingerprint,
}) {
  const migrationUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  const appUrl = env.DATABASE_URL;
  const shadowUrl = env.SHADOW_DATABASE_URL;
  if (!migrationUrl || !appUrl || !shadowUrl) throw new Error('DATABASE_URL, MIGRATION_DATABASE_URL, and SHADOW_DATABASE_URL must be configured.');
  const migrationTarget = assertPublicSchemaUrl(migrationUrl, 'MIGRATION_DATABASE_URL', env);
  const appTarget = assertPublicSchemaUrl(appUrl, 'DATABASE_URL', env);
  assertPublicSchemaUrl(shadowUrl, 'SHADOW_DATABASE_URL', env);
  assertDedicatedShadowName(migrationUrl, shadowUrl, env);
  const databaseName = decodeURIComponent(migrationTarget.pathname.slice(1));
  if (!databaseName || decodeURIComponent(appTarget.pathname.slice(1)) !== databaseName) {
    throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must select the same database name.');
  }
  validateProfile(profile, env, databaseName, migrationTarget.hostname.replaceAll(/(?:^\[|\]$)/gu, '').toLowerCase());
  const ownerRole = decodeURIComponent(migrationTarget.username);
  const manifestSha256 = fingerprintFn();

  // Verify existing profile and interrupted-run fingerprint before any schema migration.
  let identity = await readIdentityFn(migrationUrl);
  if (identity.target_class && identity.target_class !== profile) {
    throw new Error(`Database target class is ${identity.target_class}; refusing to reuse it as ${profile}.`);
  }
  const incomplete = identity.phase !== 'foundation-seed';
  if (incomplete && identity.manifest_sha256 && identity.manifest_sha256 !== manifestSha256) {
    throw new Error('Database bootstrap artifacts changed during an interrupted phase; stop and perform an explicit recovery review before resume.');
  }

  const databaseUuid = identity.database_uuid || crypto.randomUUID();
  await setDatabaseSettingsFn(migrationUrl, databaseName, {
    // Persist the incomplete marker first. If the process stops while the following
    // ALTER DATABASE settings are applied, a previous completed phase cannot mask it.
    'app.bootstrap_phase': 'bootstrap-started',
    'app.database_uuid': databaseUuid,
    'app.database_target_class': profile,
    'app.bootstrap_manifest_sha256': manifestSha256,
  });
  const migrationIdentity = await readIdentityFn(migrationUrl);
  const appIdentity = await readIdentityFn(appUrl);
  if (migrationIdentity.database !== databaseName || appIdentity.database !== databaseName ||
      !migrationIdentity.database_uuid || migrationIdentity.database_uuid !== appIdentity.database_uuid) {
    throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL do not resolve to the same UUID-stamped PostgreSQL database.');
  }

  const shadowIdentity = await provisionShadowDatabaseFn(shadowUrl, databaseName);
  if (shadowIdentity.databaseUuid === migrationIdentity.database_uuid || shadowIdentity.database === databaseName) {
    throw new Error('SHADOW_DATABASE_URL resolves to the migration target database; refusing to allow Prisma shadow reconstruction.');
  }

  const migrationStatus = await deployMigrationsFn({ env: { ...env, DATABASE_URL: migrationUrl, MIGRATION_DATABASE_URL: migrationUrl, SHADOW_DATABASE_URL: shadowUrl } });
  identity = await readIdentityFn(migrationUrl);
  if (identity.target_class && identity.target_class !== profile) {
    throw new Error(`Database target class changed during bootstrap; refusing profile ${profile}.`);
  }
  if (fingerprintFn() !== manifestSha256) {
    throw new Error('Bootstrap artifacts changed during migration deploy; stop and perform an explicit recovery review.');
  }
  await setDatabaseSettingsFn(migrationUrl, databaseName, { 'app.bootstrap_phase': 'schema' });

  const grants = await grantApplicationRoleFn(migrationUrl, appUrl, databaseName, ownerRole);
  await setDatabaseSettingsFn(migrationUrl, databaseName, { 'app.bootstrap_phase': 'app-role-grants' });
  runSeedFn(profile, { ...env, DATABASE_URL: appUrl });
  await setDatabaseSettingsFn(migrationUrl, databaseName, { 'app.bootstrap_phase': 'foundation-seed' });

  identity = await readIdentityFn(migrationUrl);
  return {
    database: databaseName,
    profile,
    databaseUuid: identity.database_uuid,
    manifestSha256: identity.manifest_sha256,
    completedPhase: identity.phase,
    migrationState: migrationStatus.classification,
    appRole: grants.appRole,
    appRoleGrantsApplied: grants.grantsApplied,
    shadowDatabase: shadowIdentity.database,
    shadowDatabaseUuid: shadowIdentity.databaseUuid,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await bootstrap({ profile: parseProfile(process.argv.slice(2)) });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(`Database bootstrap stopped: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
