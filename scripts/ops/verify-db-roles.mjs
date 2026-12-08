#!/usr/bin/env node

/**
 * @description Verifies app, migration, and backup PostgreSQL role privilege boundaries without mutating data.
 * @usage node scripts/ops/verify-db-roles.mjs --app-url "$DATABASE_URL" --migration-url "$MIGRATION_DATABASE_URL" --backup-url "$BACKUP_DATABASE_URL"
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const { Client } = pg;

export function readDotenvValues({ cwd = process.cwd() } = {}) {
  const envPath = join(cwd, '.env');
  if (!existsSync(envPath)) return {};
  return dotenv.parse(readFileSync(envPath));
}

function firstNonEmpty(...values) {
  return values.find((value) => typeof value === 'string' && value.length > 0);
}

export function parseArgs(argv, { env = process.env, cwd = process.cwd(), dotenvValues = readDotenvValues({ cwd }) } = {}) {
  const args = {
    appUrl: firstNonEmpty(env.APP_DATABASE_URL, env.DATABASE_URL, dotenvValues.APP_DATABASE_URL, dotenvValues.DATABASE_URL),
    migrationUrl: firstNonEmpty(env.MIGRATION_DATABASE_URL, dotenvValues.MIGRATION_DATABASE_URL),
    backupUrl: firstNonEmpty(env.BACKUP_DATABASE_URL, dotenvValues.BACKUP_DATABASE_URL),
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--app-url') { args.appUrl = argv[i + 1]; i += 1; }
    else if (arg === '--migration-url') { args.migrationUrl = argv[i + 1]; i += 1; }
    else if (arg === '--backup-url') { args.backupUrl = argv[i + 1]; i += 1; }
    else if (arg === '--json') args.json = true;
    else if (arg === '--help') printUsage(0);
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return args;
}

function printUsage(exitCode) {
  console.log('Usage: node scripts/ops/verify-db-roles.mjs [--app-url URL] [--migration-url URL] [--backup-url URL] [--json]');
  process.exit(exitCode);
}

export async function inspectRole(label, connectionString) {
  if (!connectionString) {
    return { label, configured: false, failures: [`${label} URL is not configured`] };
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT
        current_user AS role_name,
        has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_schema,
        COALESCE(has_table_privilege(current_user, to_regclass('public."User"'), 'INSERT'), false) AS can_insert_user,
        COALESCE(has_table_privilege(current_user, to_regclass('public."User"'), 'UPDATE'), false) AS can_update_user,
        COALESCE(has_table_privilege(current_user, to_regclass('public."User"'), 'DELETE'), false) AS can_delete_user,
        COALESCE(has_table_privilege(current_user, to_regclass('public."User"'), 'SELECT'), false) AS can_select_user
    `);
    return { label, configured: true, ...rows[0], failures: [] };
  } finally {
    await client.end();
  }
}

export function validate(results) {
  const failures = [];
  const app = results.find((result) => result.label === 'app');
  const migration = results.find((result) => result.label === 'migration');
  const backup = results.find((result) => result.label === 'backup');

  if (!app?.configured) failures.push('App role URL is missing.');
  if (!migration?.configured) failures.push('Migration role URL is missing.');
  if (!backup?.configured) failures.push('Backup role URL is missing.');

  if (app?.can_create_schema) failures.push(`App role ${app.role_name} must not have CREATE on schema public.`);
  if (migration?.configured && !migration.can_create_schema) failures.push(`Migration role ${migration.role_name} must have CREATE on schema public.`);
  if (backup?.can_create_schema) failures.push(`Backup role ${backup.role_name} must not have CREATE on schema public.`);
  if (backup?.can_insert_user || backup?.can_update_user || backup?.can_delete_user) {
    failures.push(`Backup role ${backup.role_name} must not have INSERT, UPDATE, or DELETE on User.`);
  }
  if (backup?.configured && !backup.can_select_user) failures.push(`Backup role ${backup.role_name} must be able to SELECT User for pg_dump.`);

  return failures;
}

export async function main({ argv = process.argv.slice(2), cwd = process.cwd(), env = process.env } = {}) {
  const args = parseArgs(argv, { cwd, env });
  const results = await Promise.all([
    inspectRole('app', args.appUrl),
    inspectRole('migration', args.migrationUrl),
    inspectRole('backup', args.backupUrl),
  ]);
  const failures = validate(results);
  const payload = { ok: failures.length === 0, failures, roles: results };

  if (args.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    for (const role of results) {
      console.log(`db_role label=${role.label} configured=${role.configured} role=${role.role_name ?? 'missing'} create_schema=${Boolean(role.can_create_schema)} select_user=${Boolean(role.can_select_user)} write_user=${Boolean(role.can_insert_user || role.can_update_user || role.can_delete_user)}`);
    }
    console.log(`db_role_verification=${payload.ok ? 'passed' : 'failed'}`);
    for (const failure of failures) console.error(failure);
  }

  if (!payload.ok) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    console.error(`db_role_verification=failed reason=${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

