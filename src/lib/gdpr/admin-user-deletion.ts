import type prismaDefault from '@/lib/prisma';
import { Prisma } from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { eraseUserPersonalData } from '@/lib/gdpr/user-data';

type AdminPrismaClient = typeof prismaDefault;

/**
 * Outcome of an admin-initiated user hard delete (AUDIT-20260613-028).
 *
 * - `deleted`: the User row was physically removed (account had no retained
 *   content — typical for pending/abandoned registrations).
 * - `anonymized`: the account had authored content that the GDPR erasure path
 *   intentionally retains in scrubbed form; the User row stays as the same
 *   anonymized tombstone the self-service erasure produces.
 *
 * Per-model retention matrix (AUDIT-20261018-006; reconciles this narrative
 * with the schema — NO schema change, comment only):
 * - DESTROYED on a successful physical delete (`onDelete: Cascade` to User):
 *   `Pitch` + `CaseWithProvenance` + `PitchEndorsement`, `Message`,
 *   `Connection`, recipient-side `Notification`, reactions/annotations,
 *   `EventRsvp`, `EventOrganizer`, `CommunityMember`,
 *   `IssueDispute`/`IssueVouch`, `Appreciate`, `MatchRejectionLog`,
 *   `CoachMeConsent`/`CoachMeSession`, `MentorProfile`, `CompassProfile`,
 *   skills/values/interests/functional-profile/onboarding rows, sessions,
 *   tokens, `PageVisitLog`, reflections/diagnostics, saved opportunities,
 *   signal votes/corroborations/links/items, phenomena views/grants/bindings,
 *   `ForwardReciprocityPrompt`, user-side `ResearchMembership`,
 *   `InitiativeRole`. (Erasure pre-deletes most of these; the cascade is the
 *   backstop on the hard-delete path.)
 * - RETAINED + scrubbed in place (required FK, implicit Restrict — these rows
 *   are what make the physical delete fail and yield `anonymized`):
 *   `FeedPost`, `FeedComment`, `Story`, `StoryComment`, all eight
 *   modality offers/requests, `Initiative` (+`InitiativeUpdate`,
 *   `InterventionRecord`), `SocialIssue`, `WeakSignal` (+patterns/collections),
 *   `Energy*`, `SystemsCanvas*`, `Board`, `Event`, `Volunteer*`, `IdeaPost`/
 *   `IdeaComment` (+`IdeaVote`, pre-deleted by erasure), `NetworkRetrospective`,
 *   owned `Community` (tombstoned owner), moderation `Report`s.
 * - RETAINED + disowned (`onDelete: SetNull` — survive either outcome):
 *   `AuditLog`, `Feedback`, `Campaign`, `SchedulingPoll`/`SchedulingResponse`,
 *   `ResearchFinding`/`ResearchLink`, inviter-side `ResearchMembership`,
 *   sender-side `Notification`, invite recipient/revoker links,
 *   phenomena steward/import-run links.
 */
export type AdminUserDeletionOutcome = 'deleted' | 'anonymized';

// When @prisma/adapter-pg is active, FK/restrict violations surface as DriverAdapterError.
// Two PostgreSQL SQLSTATE codes matter:
//   23503 (foreign_key_violation) → adapter maps to kind='ForeignKeyConstraintViolation'
//   23001 (restrict_violation)    → adapter default: kind='postgres', code='23001'
type DriverAdapterCause = { kind?: unknown; code?: unknown; constraint?: { index?: unknown; fields?: unknown[] } };
function driverAdapterCause(error: unknown): DriverAdapterCause | null {
  if (error === null || typeof error !== 'object') return null;
  if ((error as { name?: unknown }).name !== 'DriverAdapterError') return null;
  const cause = (error as { cause?: DriverAdapterCause }).cause;
  return cause ?? null;
}

/** Prisma P2003 / PostgreSQL 23001 = foreign key / restrict constraint violation. */
export function isForeignKeyConstraintViolation(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return true;
  const cause = driverAdapterCause(error);
  if (cause == null) return false;
  return cause.kind === 'ForeignKeyConstraintViolation' ||
    (cause.kind === 'postgres' && (cause.code === '23001' || cause.code === '23503'));
}

function prismaConstraintName(error: Prisma.PrismaClientKnownRequestError): string | null {
  const meta = error.meta as { constraint?: unknown; field_name?: unknown } | undefined;
  if (meta == null) return null;
  const name = meta.constraint ?? meta.field_name;
  return typeof name === 'string' ? name : null;
}

function driverAdapterConstraintName(c: NonNullable<DriverAdapterCause['constraint']>): string | null {
  if (typeof c.index === 'string') return c.index;
  const first = Array.isArray(c.fields) ? c.fields[0] : undefined;
  return typeof first === 'string' ? first : null;
}

/** Best-effort name of the violated FK constraint/field for operator-facing errors. */
export function foreignKeyConstraintName(error: unknown): string | null {
  if (!isForeignKeyConstraintViolation(error)) return null;
  if (error instanceof Prisma.PrismaClientKnownRequestError) return prismaConstraintName(error);
  const cause = driverAdapterCause(error);
  const c = cause?.constraint;
  return c == null ? null : driverAdapterConstraintName(c);
}

/**
 * Admin hard delete of a user account, routed through the shared GDPR erasure
 * machinery so admin deletion and self-service erasure stay one
 * implementation (AUDIT-20260613-028).
 *
 * 1. Run the full erasure transaction (`buildUserErasureOperations`) — wipes
 *    PII, sessions, analytics rows (incl. `PageVisitLog`), messages, and
 *    anonymizes retained authored content in place.
 * 2. Best-effort physical delete of the emptied User row. ~34 required
 *    `User` relations default to `onDelete: Restrict`, so this succeeds only
 *    when no anonymized content rows remain; an FK violation here is the
 *    expected signal for the `anonymized` outcome, not an error.
 */
export async function adminHardDeleteUser(client: AdminPrismaClient, userId: string): Promise<AdminUserDeletionOutcome> {
  await eraseUserPersonalData(client, userId);
  // Erasure audit (Wave4-C): post-transaction so the erasure's own auditLog scrub
  // cannot null it; subject link stays out (identity in entityId only).
  await createAuditLog({
    action: 'DELETE',
    entityType: 'User',
    entityId: userId,
    metadata: { via: 'admin' },
  });
  try {
    await client.user.delete({ where: { id: userId }, select: { id: true } });
    return 'deleted';
  } catch (error) {
    if (isForeignKeyConstraintViolation(error)) {
      return 'anonymized';
    }
    throw error;
  }
}
