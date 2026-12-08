/**
 * @file scripts/ops/backup-artifact-pattern.mjs
 * @description Single source of truth for database backup artifact filenames.
 * Imported by both scripts/ops/verify-backup-freshness.mjs (the CLI verifier)
 * and scripts/ops/prod-alerts/lib/checks.mjs (the freshness alert evaluator)
 * so the two can never disagree about which files count as backups.
 */

export const BACKUP_NAME_PATTERN = /^changemappers_\d{8}_\d{6}\.dump(?:\.age)?$/;

/**
 * @param {string} name
 * @param {boolean} [encryptedOnly=true]
 */
export function isBackupArtifact(name, encryptedOnly = true) {
  if (!BACKUP_NAME_PATTERN.test(name)) return false;
  return encryptedOnly ? name.endsWith('.dump.age') : true;
}
