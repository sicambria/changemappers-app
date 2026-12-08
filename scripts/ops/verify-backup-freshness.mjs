#!/usr/bin/env node

/**
 * @file scripts/ops/verify-backup-freshness.mjs
 * @description Verifies that the latest database backup artifact is recent enough for production RPO evidence.
 * @usage node scripts/ops/verify-backup-freshness.mjs --dir /backups --max-age-hours 26
 */
import fs from 'node:fs';
import path from 'node:path';
import { BACKUP_NAME_PATTERN } from './backup-artifact-pattern.mjs';

const DEFAULT_MAX_AGE_HOURS = 26;

function parseArgs(argv) {
  const args = {
    dir: process.env.BACKUP_DIR || '/backups',
    maxAgeHours: Number(process.env.BACKUP_MAX_AGE_HOURS || DEFAULT_MAX_AGE_HOURS),
    allowPlaintext: process.env.ALLOW_PLAINTEXT_BACKUP_FRESHNESS === '1',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dir') {
      args.dir = argv[i + 1]; i += 1;
    } else if (arg === '--max-age-hours') {
      args.maxAgeHours = Number(argv[i + 1]); i += 1;
    } else if (arg === '--allow-plaintext') {
      args.allowPlaintext = true;
    } else if (arg === '--help') {
      printUsage(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!args.dir) throw new Error('Backup directory is required.');
  if (!Number.isFinite(args.maxAgeHours) || args.maxAgeHours <= 0) {
    throw new Error('--max-age-hours must be a positive number.');
  }

  return args;
}

function printUsage(exitCode) {
  console.log('Usage: node scripts/ops/verify-backup-freshness.mjs [--dir /backups] [--max-age-hours 26] [--allow-plaintext]');
  process.exit(exitCode);
}

function findLatestBackup(dir, allowPlaintext) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    // Symlinks never count as artifacts (even though lstat below would not
    // follow them either, excluding them here states the invariant plainly).
    .filter(entry => entry.isFile() && !entry.isSymbolicLink())
    .map(entry => entry.name)
    .filter(name => BACKUP_NAME_PATTERN.test(name))
    .filter(name => allowPlaintext || name.endsWith('.dump.age'))
    .map(name => {
      const filePath = path.join(dir, name);
      // lstat (not stat): a symlinked path must not resolve through the link
      // when deciding which artifact is newest (AUDIT-20261019-038).
      const stat = fs.lstatSync(filePath);
      return { name, mtimeMs: stat.mtimeMs, size: stat.size };
    })
    .filter(backup => backup.size > 0)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  return entries[0] ?? null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(args.dir)) {
    throw new Error(`Backup directory does not exist: ${args.dir}`);
  }

  const latest = findLatestBackup(args.dir, args.allowPlaintext);
  if (!latest) {
    const encryptedOnly = args.allowPlaintext ? '' : ' encrypted';
    throw new Error(`No non-empty${encryptedOnly} changemappers database backup artifacts found in ${args.dir}.`);
  }

  const ageHours = (Date.now() - latest.mtimeMs) / 3_600_000;
  if (ageHours > args.maxAgeHours) {
    throw new Error(`Latest backup ${latest.name} is ${ageHours.toFixed(2)} hours old, exceeding ${args.maxAgeHours} hours.`);
  }

  console.log(`backup_freshness=passed file=${latest.name} age_hours=${ageHours.toFixed(2)} max_age_hours=${args.maxAgeHours}`);
}

try {
  main();
} catch (error) {
  console.error(`backup_freshness=failed reason=${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
