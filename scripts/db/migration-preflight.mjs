#!/usr/bin/env node
/**
 * @description Reconstructs the exact applied Prisma migration prefix in a dedicated shadow database before deploy.
 * @usage node scripts/db/migration-preflight.mjs preflight|deploy
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { assertPostgresUrl, createPgConnectionConfig, shadowSuffixMatchesTarget } from './postgres-url-policy.mjs';
import { parse as parseDotenv } from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const migrationsDir = path.join(root, 'prisma', 'migrations');
const legacyManifestPath = path.join(root, 'prisma', 'legacy-migrations', 'manifest.json');
const reconciliationPath = path.join(root, 'prisma', 'legacy-migrations', 'reconciliation.json');
const baselineName = '20261002100000_baseline_current_schema';
const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');

/** @param {{ env?: Record<string, string | undefined>, envPath?: string }} [options] */
export function readMigrationEnvironment({ env = process.env, envPath = path.join(root, '.env') } = {}) {
  if (env.PRECOMMIT_SAFE_INTEGRATION === '1') return { ...env };
  return { ...(fs.existsSync(envPath) ? parseDotenv(fs.readFileSync(envPath)) : {}), ...env };
}

function readEnv() {
  return readMigrationEnvironment();
}

function digest(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function latestByName(rows) {
  const latest = new Map();
  for (const row of rows) {
    const previous = latest.get(row.migration_name);
    if (!previous || new Date(row.started_at) >= new Date(previous.started_at)) latest.set(row.migration_name, row);
  }
  return latest;
}

function redactedOutput(result, env) {
  let output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  for (const key of ['DATABASE_URL', 'MIGRATION_DATABASE_URL', 'SHADOW_DATABASE_URL']) {
    if (env[key]) output = output.replaceAll(env[key], '[redacted database URL]');
  }
  return output.trim();
}

async function readTarget(databaseUrl) {
  const client = new Client({ ...createPgConnectionConfig(databaseUrl), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await client.connect();
  try {
    const identity = (await client.query(`
      SELECT current_database() AS database, current_user AS role,
             inet_server_addr()::text AS server_address, inet_server_port() AS server_port,
             current_setting('app.database_uuid', true) AS database_uuid,
             (SELECT count(*)::int FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations') AS table_count,
             to_regclass('public._prisma_migrations') IS NOT NULL AS has_ledger
    `)).rows[0];
    const rows = identity.has_ledger
      ? (await client.query('SELECT migration_name, checksum, started_at, finished_at, rolled_back_at FROM public._prisma_migrations ORDER BY started_at')).rows
      : [];
    return { identity, rows };
  } finally {
    await client.end();
  }
}

function makePrefixDirectory(activeNames) {
  const prefixDir = fs.mkdtempSync(path.join(os.tmpdir(), 'changemappers-migration-prefix-'));
  fs.copyFileSync(path.join(migrationsDir, 'migration_lock.toml'), path.join(prefixDir, 'migration_lock.toml'));
  for (const name of activeNames) fs.cpSync(path.join(migrationsDir, name), path.join(prefixDir, name), { recursive: true });
  return prefixDir;
}

function runPrisma(args, env, spawnSyncFn = spawnSync) {
  const result = spawnSyncFn(process.execPath, [prismaCli, ...args], { cwd: root, env, encoding: 'utf8', windowsHide: true });
  return { exitCode: result.status ?? 1, output: redactedOutput(result, env) };
}

export function findMissingLegacyNames(latest, legacyHashes) {
  const hasLegacy = [...latest.keys()].some((name) => legacyHashes.has(name));
  if (!hasLegacy) return [];
  const missing = [];
  for (const name of legacyHashes.keys()) {
    if (!latest.has(name)) missing.push(name);
  }
  return missing;
}

export function validateLedgerRows(latest, legacyHashes, activeNames, database, reconciled = new Map()) {
  const errors = [];
  for (const [name, row] of latest) {
    if (!row.finished_at && !row.rolled_back_at) errors.push('migration ' + name + ' has an unfinished failed attempt');
    if (legacyHashes.has(name) && row.checksum !== legacyHashes.get(name) && row.checksum !== reconciled.get(name)) {
      errors.push('legacy migration ' + name + ' checksum differs from the frozen archive');
    }
    if (!legacyHashes.has(name) && !activeNames.includes(name)) errors.push('database contains unknown migration ' + name);
  }
  for (const name of findMissingLegacyNames(latest, legacyHashes)) {
    errors.push('legacy migration ' + name + ' is missing from the applied ledger (behind cutoff)');
  }
  if (errors.length > 0) throw new Error('Migration preflight refused ' + database + ': ' + errors.join('; '));
}

const CHECKSUM_PATTERN = /^[0-9a-f]{64}$/u;

function assertChecksumField(entry, name, key) {
  if (typeof entry?.[key] !== 'string' || !CHECKSUM_PATTERN.test(entry[key])) {
    throw new Error('Migration preflight refused: reconciliation entry ' + name + ' has an invalid ' + key + ' (expected 64-character lowercase hex)');
  }
}

function assertTextField(entry, name, key) {
  if (typeof entry?.[key] !== 'string' || entry[key].trim().length === 0) {
    throw new Error('Migration preflight refused: reconciliation entry ' + name + ' is missing required ' + key);
  }
}

function validateReconciliationEntry(entry, legacyHashes, reconciled) {
  const name = entry?.name;
  if (typeof name !== 'string' || name.length === 0) {
    throw new Error('Migration preflight refused: reconciliation entry has no migration name');
  }
  if (reconciled.has(name)) {
    throw new Error('Migration preflight refused: duplicate reconciliation entry for ' + name);
  }
  if (!legacyHashes.has(name)) {
    throw new Error('Migration preflight refused: reconciliation entry ' + name + ' is not in the frozen manifest');
  }
  assertChecksumField(entry, name, 'appliedChecksum');
  assertChecksumField(entry, name, 'archivedChecksum');
  if (entry.archivedChecksum !== legacyHashes.get(name)) {
    throw new Error('Migration preflight refused: reconciliation entry ' + name + ' archived checksum does not match the frozen manifest');
  }
  assertTextField(entry, name, 'provenance');
  assertTextField(entry, name, 'explanation');
  return name;
}

/**
 * Loads the additive legacy-checksum reconciliation file. Every validation failure
 * throws: a missing/malformed file, a wrong format version, a duplicate name, a
 * name outside the frozen manifest, or an archived checksum that no longer matches
 * the manifest all refuse before any database comparison. The frozen manifest and
 * archived SQL are never consulted for mutation here, only for equality.
 */
export function loadReconciliation(legacyHashes, filePath = reconciliationPath) {
  if (!fs.existsSync(filePath)) {
    throw new Error('Migration preflight refused: reconciliation file is missing: ' + filePath);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error('Migration preflight refused: reconciliation file has invalid JSON (' + (error instanceof Error ? error.message : String(error)) + ')');
  }
  if (parsed?.formatVersion !== 1 || !Array.isArray(parsed?.entries)) {
    throw new Error('Migration preflight refused: reconciliation file has unsupported format version (expected formatVersion 1 with an entries array)');
  }
  const reconciled = new Map();
  for (const entry of parsed.entries) {
    const name = validateReconciliationEntry(entry, legacyHashes, reconciled);
    reconciled.set(name, entry.appliedChecksum);
  }
  return reconciled;
}

export function buildAppliedPrefix({ latest, activeNames, baselineRow, legacyPresent, identity, baselinePath }) {
  if (legacyPresent && !baselineRow) {
    throw new Error('Migration preflight refused ' + identity.database + ': legacy history must complete the clone conversion and guarded baseline resolution before deploy.');
  }
  if (baselineRow && (!baselineRow.finished_at || baselineRow.rolled_back_at || baselineRow.checksum !== digest(baselinePath))) {
    throw new Error('Migration preflight refused ' + identity.database + ': baseline row is failed or its checksum differs from the active baseline.');
  }
  if (!baselineRow) {
    if (identity.table_count === 0) return [];
    throw new Error('Migration preflight refused ' + identity.database + ': non-empty database has no recognized baseline.');
  }

  const appliedPrefix = [];
  let pendingSeen = false;
  for (const name of activeNames) {
    const row = latest.get(name);
    if (!row?.finished_at || row.rolled_back_at) {
      pendingSeen = true;
      continue;
    }
    if (pendingSeen) throw new Error('Migration preflight refused ' + identity.database + ': applied migrations are not a contiguous prefix (' + name + ').');
    if (row.checksum !== digest(path.join(migrationsDir, name, 'migration.sql'))) {
      throw new Error('Migration preflight refused ' + identity.database + ': active migration ' + name + ' checksum differs from its SQL file.');
    }
    appliedPrefix.push(name);
  }
  if (appliedPrefix[0] !== baselineName) {
    throw new Error('Migration preflight refused ' + identity.database + ': the current-schema baseline is not the first applied active migration.');
  }
  return appliedPrefix;
}

export function assertDedicatedShadowName(databaseUrl, shadowUrl, env) {
  const target = assertPostgresUrl(databaseUrl, 'Migration target URL', env);
  const shadow = assertPostgresUrl(shadowUrl, 'SHADOW_DATABASE_URL', env);
  const targetName = decodeURIComponent(target.pathname.slice(1));
  const shadowName = decodeURIComponent(shadow.pathname.slice(1));
  // Blessed ephemeral CI: GitHub Actions, or the dockerized runner which replicates
  // the exact GitHub service names on ci-postgres (docs/errors/2026-11/20261119-docker-ci-shadow-gate.md).
  // A bare DB_BOOTSTRAP_PROFILE without CI=true, or CI without either marker, stays rejected.
  const blessedCi = env.CI === 'true' && (env.GITHUB_ACTIONS === 'true' || env.DB_BOOTSTRAP_PROFILE === 'ci');
  let matches = false;

  if (targetName === 'changemappers') {
    matches = shadowName === 'changemappers_shadow';
  } else if (targetName === 'changemappers_e2e' && blessedCi) {
    matches = shadowName === 'changemappers_e2e_shadow';
  } else if (targetName === 'changemappers_integration' && blessedCi) {
    matches = shadowName === 'changemappers_integration_shadow';
  } else if (/^changemappers_e2e_[a-z0-9][a-z0-9_]*$/u.test(targetName)) {
    matches = shadowSuffixMatchesTarget(targetName, shadowName) === true;
  } else if (/^changemappers_integration_[a-z0-9][a-z0-9_]*$/u.test(targetName)) {
    matches = shadowSuffixMatchesTarget(targetName, shadowName) === true;
  }

  if (!matches || shadowName === targetName) {
    throw new Error('SHADOW_DATABASE_URL must name the dedicated shadow class for the selected migration target; refusing shared or unrelated databases before connection.');
  }
  if (target.hostname.toLowerCase() !== shadow.hostname.toLowerCase() || target.port !== shadow.port) {
    throw new Error('SHADOW_DATABASE_URL must use the same endpoint as the migration target.');
  }
}

function commandFailure(message, output) {
  return new Error(output ? message + String.fromCodePoint(10) + output : message);
}

export function sameDatabaseIdentity(target, shadow) {
  if (target.database_uuid && shadow.database_uuid) return target.database_uuid === shadow.database_uuid;
  // An unstamped database with the same name may be the same physical target reached through an alias.
  // Refuse conservatively; explicit bootstrap stamps database UUIDs before migrations can run.
  return target.database === shadow.database;
}

async function readDatabaseIdentity(databaseUrl) {
  const client = new Client({ ...createPgConnectionConfig(databaseUrl, 'PostgreSQL identity URL'), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await client.connect();
  try {
    return (await client.query(`SELECT current_database() AS database, inet_server_addr()::text AS server_address,
      inet_server_port() AS server_port, current_setting('app.database_uuid', true) AS database_uuid`)).rows[0];
  } finally {
    await client.end();
  }
}

async function assertShadowPrefixParity({ env, databaseUrl, identity, appliedPrefix, spawnSyncFn }) {
  const shadowUrlValue = env.SHADOW_DATABASE_URL;
  if (!shadowUrlValue) throw new Error('Set SHADOW_DATABASE_URL to a dedicated migration shadow database before deploying after baseline.');
  const shadowIdentity = await readDatabaseIdentity(shadowUrlValue);
  if (sameDatabaseIdentity(identity, shadowIdentity)) {
    throw new Error('SHADOW_DATABASE_URL resolves to the migration target database; use a physically separate shadow database.');
  }
  const prefixDir = makePrefixDirectory(appliedPrefix);
  try {
    const diff = runPrisma(['migrate', 'diff', '--from-migrations', prefixDir, '--to-config-datasource', '--exit-code'], {
      ...env,
      DATABASE_URL: databaseUrl,
      SHADOW_DATABASE_URL: shadowUrlValue,
    }, spawnSyncFn);
    if (diff.exitCode !== 0) {
      const message = 'Physical schema does not match the exact applied migration prefix for ' + identity.database +
        ' (Prisma exit ' + diff.exitCode + ').';
      throw commandFailure(message, diff.output);
    }
  } finally {
    fs.rmSync(prefixDir, { recursive: true, force: true });
  }
}

export async function preflightMigrationDeploy({ env = readEnv(), spawnSyncFn = spawnSync } = {}) {
  const databaseUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Set MIGRATION_DATABASE_URL or DATABASE_URL for the intended migration target.');
  assertPostgresUrl(databaseUrl, 'Migration target URL', env);
  if (env.SHADOW_DATABASE_URL) assertDedicatedShadowName(databaseUrl, env.SHADOW_DATABASE_URL, env);
  const { identity, rows } = await readTarget(databaseUrl);
  const latest = latestByName(rows);
  const activeNames = fs.readdirSync(migrationsDir)
    .filter((name) => fs.statSync(path.join(migrationsDir, name)).isDirectory())
    .sort((left, right) => left.localeCompare(right));
  const legacyManifest = JSON.parse(fs.readFileSync(legacyManifestPath, 'utf8'));
  const legacyHashes = new Map(legacyManifest.migrations.map((item) => [item.name, item.sha256]));
  const reconciled = loadReconciliation(legacyHashes);
  const baselinePath = path.join(migrationsDir, baselineName, 'migration.sql');
  const baselineRow = latest.get(baselineName);

  validateLedgerRows(latest, legacyHashes, activeNames, identity.database, reconciled);
  const legacyPresent = [...latest.keys()].some((name) => legacyHashes.has(name));
  const appliedPrefix = buildAppliedPrefix({ latest, activeNames, baselineRow, legacyPresent, identity, baselinePath });
  if (appliedPrefix.length > 0) {
    await assertShadowPrefixParity({ env, databaseUrl, appliedPrefix, identity, spawnSyncFn });
  }
  let classification = 'baseline-applied';
  let parity = 'match';
  if (legacyPresent) classification = 'baselined-legacy';
  else if (appliedPrefix.length === 0) {
    classification = 'empty';
    parity = 'empty';
  }
  return { database: identity.database, classification, appliedPrefix, parity };
}

export async function deployMigrations({ env = readEnv(), spawnSyncFn = spawnSync, preflightMigrationDeployFn = preflightMigrationDeploy } = {}) {
  const databaseUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Set MIGRATION_DATABASE_URL or DATABASE_URL for the intended migration target.');
  assertPostgresUrl(databaseUrl, 'Migration target URL', env);
  if (env.SHADOW_DATABASE_URL) assertDedicatedShadowName(databaseUrl, env.SHADOW_DATABASE_URL, env);
  await preflightMigrationDeployFn({ env, spawnSyncFn });
  const commandEnv = { ...env, DATABASE_URL: databaseUrl, MIGRATION_DATABASE_URL: databaseUrl };
  const deploy = runPrisma(['migrate', 'deploy'], commandEnv, spawnSyncFn);
  if (deploy.exitCode !== 0) throw commandFailure('Prisma migrate deploy failed.', deploy.output);
  const parity = runPrisma(['migrate', 'diff', '--from-config-datasource', '--to-schema', path.join(root, 'prisma', 'schema.prisma'), '--exit-code'], commandEnv, spawnSyncFn);
  if (parity.exitCode !== 0) throw commandFailure('Post-deploy schema parity failed (Prisma exit ' + parity.exitCode + ').', parity.output);
  // Return the final ledger classification and applied prefix, not the pre-deploy state.
  // This second preflight verifies the deployed prefix against the dedicated shadow DB.
  return preflightMigrationDeployFn({ env, spawnSyncFn });
}

async function main(argv) {
  const action = argv[0] || 'preflight';
  const status = action === 'deploy' ? await deployMigrations() : await preflightMigrationDeploy();
  console.log(JSON.stringify(status, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(`Migration operation stopped: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
