/**
 * Platform privilege requires TOTP enrollment (owner decision 2026-12-05).
 *
 * An admin or moderator without TOTP keeps the session, so they can still enroll,
 * but holds no admin or moderator right. `isTotpEnabled` is a required key so a
 * query that forgets to select it fails typecheck instead of refusing everyone.
 * A missing value counts as not enrolled.
 */
export type RoleRow = {
  isAdmin?: boolean | null;
  isModerator?: boolean | null;
  isTotpEnabled: boolean | null | undefined;
} | null | undefined;

export function effectivePrivileges(row: RoleRow): { isAdmin: boolean; isModerator: boolean } {
  const enrolled = row?.isTotpEnabled === true;
  return {
    isAdmin: enrolled && row?.isAdmin === true,
    isModerator: enrolled && row?.isModerator === true,
  };
}

export function needsTotpEnrollment(row: RoleRow): boolean {
  return (row?.isAdmin === true || row?.isModerator === true) && row.isTotpEnabled !== true;
}
