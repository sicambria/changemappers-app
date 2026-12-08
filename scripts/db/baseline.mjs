#!/usr/bin/env node
/**
 * @description Classifies the database migration baseline and gates rehearsal-only baseline resolution.
 * @usage node scripts/db/baseline.mjs status|resolve
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { assertPostgresUrl, createPgConnectionConfig } from './postgres-url-policy.mjs';
import { parse as parseDotenv } from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const activeMigrationsDir = path.join(root, 'prisma', 'migrations');
const legacyManifestPath = path.join(root, 'prisma', 'legacy-migrations', 'manifest.json');
const baselineName = '20261002100000_baseline_current_schema';
const baselineSqlPath = path.join(activeMigrationsDir, baselineName, 'migration.sql');

function readEnv() {
  const envFile = path.join(root, '.env');
  const fileEnv = fs.existsSync(envFile) ? parseDotenv(fs.readFileSync(envFile)) : {};
  return { ...fileEnv, ...process.env };
}

function loadManifest() {
  return JSON.parse(fs.readFileSync(legacyManifestPath, 'utf8'));
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function latestMigrationRows(rows) {
  const latest = new Map();
  for (const row of rows) {
    const previous = latest.get(row.migration_name);
    if (!previous || new Date(row.started_at) >= new Date(previous.started_at)) latest.set(row.migration_name, row);
  }
  return latest;
}

function classifyBaselineRow(row, baselineChecksum) {
  return row.checksum === baselineChecksum && row.finished_at && !row.rolled_back_at
    ? 'baseline-applied'
    : 'failed';
}

function classifyUnledgeredDatabase(tableCount, schemaDiffExit) {
  if (tableCount === 0) return 'empty';
  return schemaDiffExit === 0 ? 'unbaselined' : 'drifted';
}

function hasCompleteLegacyHistory(latest, rowNames, legacyNames) {
  const complete = legacyNames.every((name) => {
    const row = latest.get(name);
    return Boolean(row?.finished_at && !row.rolled_back_at && row.checksum === row.expectedChecksum);
  });
  return complete && rowNames.length === legacyNames.length;
}

function isLegacyPrefix(matchedNames, rowNames, legacyNames) {
  const namesMatchPrefix = matchedNames.every((name, index) => legacyNames[index] === name);
  return matchedNames.length > 0 && namesMatchPrefix && rowNames.length === matchedNames.length;
}

function classifyActiveMigrationRows(latest, activeMigrations) {
  let pendingSeen = false;
  for (const migration of activeMigrations) {
    const row = latest.get(migration.name);
    if (!row) {
      pendingSeen = true;
      continue;
    }
    if (pendingSeen) return 'unknown';
    if (!row.finished_at || row.rolled_back_at) return 'failed';
    if (row.checksum !== migration.checksum) return 'checksum-mismatch';
  }
  return null;
}

function hasInvalidLegacyRow(latest, rowNames, legacyNames) {
  return rowNames
    .filter((name) => legacyNames.includes(name))
    .some((name) => {
      const row = latest.get(name);
      return !row?.finished_at || row.rolled_back_at || !row.expectedChecksum || row.checksum !== row.expectedChecksum;
    });
}

function classifyBaselinedHistory({ latest, rowNames, legacyNames, baselineChecksum, activeMigrations }) {
  const baselineRow = latest.get(baselineName);
  if (!baselineRow) return null;
  if (classifyBaselineRow(baselineRow, baselineChecksum) !== 'baseline-applied') return 'failed';

  const active = activeMigrations.length > 0
    ? activeMigrations
    : [{ name: baselineName, checksum: baselineChecksum }];
  if (active[0].name !== baselineName) return 'unknown';
  const activeByName = new Map(active.map((migration) => [migration.name, migration.checksum]));
  const activeStatus = classifyActiveMigrationRows(latest, active);
  if (activeStatus) return activeStatus;
  if (hasInvalidLegacyRow(latest, rowNames, legacyNames)) return 'checksum-mismatch';
  const unexpected = rowNames.filter((name) => !legacyNames.includes(name) && !activeByName.has(name));
  if (unexpected.length > 0) return 'unknown';
  const legacyRowsExist = rowNames.some((name) => legacyNames.includes(name));
  return legacyRowsExist ? 'baselined-legacy' : 'baseline-applied';
}

function classifyLegacyHistory({ latest, rowNames, tableCount, legacyNames, schemaDiffExit }) {
  if (rowNames.length === 0) return classifyUnledgeredDatabase(tableCount, schemaDiffExit);
  const matchedNames = legacyNames.filter((name) => latest.has(name));
  if (hasCompleteLegacyHistory(latest, rowNames, legacyNames)) return 'legacy-complete';
  if (matchedNames.length === legacyNames.length && rowNames.length === legacyNames.length) return 'checksum-mismatch';
  return isLegacyPrefix(matchedNames, rowNames, legacyNames) ? 'behind-cutoff' : 'unknown';
}

export function classifyMigrationState({ tableCount, rows, legacyNames, baselineChecksum, schemaDiffExit, activeMigrations = [] }) {
  const latest = latestMigrationRows(rows);
  if ([...latest.values()].some((row) => !row.finished_at && !row.rolled_back_at)) return 'failed';
  if (schemaDiffExit === 2) return 'drifted';
  if (schemaDiffExit !== 0 && rows.length > 0) return 'unverifiable';
  const rowNames = [...latest.keys()];
  if (latest.has(baselineName)) {
    return classifyBaselinedHistory({ latest, rowNames, legacyNames, baselineChecksum, activeMigrations });
  }
  const unexpected = rowNames.filter((name) => name !== baselineName && !legacyNames.includes(name));
  if (unexpected.length > 0) return 'unknown';
  return classifyLegacyHistory({ latest, rowNames, tableCount, legacyNames, schemaDiffExit });
}

function compareLegacy(rows, manifest) {
  const expected = new Map(manifest.migrations.map((item) => [item.name, item.sha256]));
  const byName = new Map();
  for (const row of rows) {
    const previous = byName.get(row.migration_name);
    if (!previous || new Date(row.started_at) >= new Date(previous.started_at)) byName.set(row.migration_name, row);
  }
  return manifest.migrations.map(({ name, sha256 }) => {
    const row = byName.get(name);
    return {
      name,
      expectedChecksum: expected.get(name),
      checksum: row?.checksum ?? null,
      finished: Boolean(row?.finished_at && !row.rolled_back_at),
      startedAt: row?.started_at ?? null,
      matches: Boolean(row?.finished_at && !row.rolled_back_at && row.checksum === sha256),
    };
  });
}

function describeSchemaParity(exitCode) {
  if (exitCode === 0) return 'match';
  if (exitCode === 2) return 'drift';
  return 'unavailable';
}

function schemaDiff(env) {
  const result = spawnSync(process.execPath, [
    path.join(root, 'node_modules', 'prisma', 'build', 'index.js'),
    'migrate', 'diff', '--from-config-datasource', '--to-schema', path.join(root, 'prisma', 'schema.prisma'), '--exit-code',
  ], { cwd: root, env, encoding: 'utf8', windowsHide: true });
  return { exitCode: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

async function inspectDatabase(env) {
  const databaseUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Set MIGRATION_DATABASE_URL or DATABASE_URL for the intended target database.');
  const url = assertPostgresUrl(databaseUrl, 'Migration target URL', env);
  const client = new Client({ ...createPgConnectionConfig(databaseUrl), connectionTimeoutMillis: 5000, query_timeout: 10000 });
  await client.connect();
  try {
    const identityResult = await client.query(`
      SELECT current_database() AS database,
             current_user AS role,
             current_setting('app.database_uuid', true) AS database_uuid,
             current_setting('app.database_target_class', true) AS target_class,
             current_setting('app.restore_manifest_sha256', true) AS restore_manifest_sha256,
             (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations') AS table_count,
             to_regclass('public._prisma_migrations') IS NOT NULL AS has_migration_table
    `);
    const identity = identityResult.rows[0];
    let rows = [];
    if (identity.has_migration_table) {
      const migrationResult = await client.query(`
        SELECT migration_name, checksum, started_at, finished_at, rolled_back_at
        FROM public._prisma_migrations
        ORDER BY started_at ASC
      `);
      rows = migrationResult.rows;
    }
    const manifest = loadManifest();
    const baselineChecksum = sha256File(baselineSqlPath);
    const activeMigrations = fs.readdirSync(activeMigrationsDir)
      .filter((name) => fs.statSync(path.join(activeMigrationsDir, name)).isDirectory())
      .sort((left, right) => left.localeCompare(right))
      .map((name) => ({ name, checksum: sha256File(path.join(activeMigrationsDir, name, 'migration.sql')) }));
    const expected = compareLegacy(rows, manifest);
    const rowsForClassifier = rows.map((row) => ({
      ...row,
      expectedChecksum: expected.find((item) => item.name === row.migration_name)?.expectedChecksum,
    }));
    const diff = identity.table_count > 0 ? schemaDiff({ ...env, DATABASE_URL: databaseUrl }) : { exitCode: 0, stdout: '', stderr: '' };
    const classification = classifyMigrationState({
      tableCount: identity.table_count,
      rows: rowsForClassifier,
      legacyNames: manifest.migrations.map((item) => item.name),
      baselineChecksum,
      schemaDiffExit: diff.exitCode,
      activeMigrations,
    });
    const latest = new Map();
    for (const row of rows) {
      const previous = latest.get(row.migration_name);
      if (!previous || new Date(row.started_at) >= new Date(previous.started_at)) latest.set(row.migration_name, row);
    }
    return {
      classification,
      database: identity.database,
      role: identity.role,
      host: url.hostname.replaceAll(/(?:^\[|\]$)/gu, '').toLowerCase(),
      port: url.port || '5432',
      databaseUuid: identity.database_uuid || null,
      targetClass: identity.target_class || null,
      restoreManifestSha256: identity.restore_manifest_sha256 || null,
      tableCount: identity.table_count,
      ledgerRowCount: rows.length,
      successfulLegacyCount: expected.filter((item) => item.matches).length,
      expectedLegacyCount: manifest.count,
      failedCount: [...latest.values()].filter((row) => !row.finished_at && !row.rolled_back_at).length,
      schemaParity: describeSchemaParity(diff.exitCode),
      schemaDiff: `${diff.stdout}${diff.stderr}`.trim(),
      baselineChecksum,
      legacyChecks: expected.filter((item) => rows.some((row) => row.migration_name === item.name) && !item.matches).map(({ name, checksum, expectedChecksum, finished }) => ({ name, checksum, expectedChecksum, finished })),
    };
  } finally {
    await client.end();
  }
}

function runResolve(env) {
  const migrationUrl = env.MIGRATION_DATABASE_URL || env.DATABASE_URL;
  const commandEnv = { ...env, DATABASE_URL: migrationUrl, MIGRATION_DATABASE_URL: migrationUrl };
  const result = spawnSync(process.execPath, [
    path.join(root, 'node_modules', 'prisma', 'build', 'index.js'),
    'migrate', 'resolve', '--applied', baselineName,
  ], { cwd: root, env: commandEnv, stdio: 'inherit', windowsHide: true });
  return result.status ?? 1;
}

async function main(argv) {
  const action = argv[0] || 'status';
  const env = readEnv();
  const status = await inspectDatabase(env);
  if (action === 'status') {
    console.log(JSON.stringify(status, null, 2));
    process.exitCode = ['drifted', 'failed', 'unknown', 'unverifiable', 'behind-cutoff', 'checksum-mismatch'].includes(status.classification) ? 2 : 0;
    return;
  }
  if (action !== 'resolve') throw new Error('Usage: node scripts/db/baseline.mjs status|resolve');

  const confirmationUuid = env.DB_BASELINE_CONFIRM_UUID;
  const confirmationManifest = env.DB_BASELINE_RESTORE_MANIFEST_SHA256;
  if (!['127.0.0.1', 'localhost', '::1'].includes(status.host.replaceAll(/(?:^\[|\]$)/gu, '').toLowerCase())) {
    throw new Error('Baseline resolution is restricted to a local rehearsal database.');
  }
  if (status.targetClass !== 'baseline-rehearsal') {
    throw new Error('Baseline resolution is restricted to a database explicitly stamped baseline-rehearsal.');
  }
  if (!status.databaseUuid || confirmationUuid !== status.databaseUuid) {
    throw new Error('Set DB_BASELINE_CONFIRM_UUID to the exact database UUID printed by status.');
  }
  if (!/^[a-f0-9]{64}$/iu.test(confirmationManifest || '') || confirmationManifest !== status.restoreManifestSha256) {
    throw new Error('Restore manifest confirmation is missing or does not match the frozen rehearsal manifest.');
  }
  if (!['legacy-complete', 'unbaselined'].includes(status.classification) || status.schemaParity !== 'match') {
    throw new Error(`Cannot resolve baseline for classification=${status.classification} schemaParity=${status.schemaParity}.`);
  }

  process.exitCode = runResolve(env);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(`Database baseline operation stopped: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
