/**
 * @description Shared constructive-dispute vocabulary (client + server safe).
 * The controlled taxonomy for *what* is being contested on a social issue.
 * Kept outside `@/app/actions/*` because client components cannot import
 * non-function values from `'use server'` modules.
 */

export const DISPUTE_KINDS = [
  'DATA_POINT',
  'SCOPE',
  'WORDING_FRAMING',
  'EVIDENCE_QUALITY',
  'BIAS',
  'OTHER',
] as const;

export type DisputeKindValue = (typeof DISPUTE_KINDS)[number];

export function normalizeDisputeKind(raw: unknown): DisputeKindValue {
  return typeof raw === 'string' && (DISPUTE_KINDS as readonly string[]).includes(raw)
    ? (raw as DisputeKindValue)
    : 'OTHER';
}

export const DISPUTE_PROPOSAL_STATUSES = ['OPEN', 'ACCEPTED', 'DECLINED'] as const;

export type DisputeProposalStatusValue = (typeof DISPUTE_PROPOSAL_STATUSES)[number];

/** The two terminal outcomes a resolver can give an OPEN improvement proposal. */
export const DISPUTE_RESOLUTIONS = ['ACCEPTED', 'DECLINED'] as const;

export type DisputeResolutionValue = (typeof DISPUTE_RESOLUTIONS)[number];

export function isDisputeResolution(raw: unknown): raw is DisputeResolutionValue {
  return typeof raw === 'string' && (DISPUTE_RESOLUTIONS as readonly string[]).includes(raw);
}

/** Issue states that accept a new improvement proposal. RESOLVED and ARCHIVED are
 * closed: flipping them to DISPUTED would be undone to PUBLISHED, losing the state. */
const DISPUTABLE_ISSUE_STATUSES: ReadonlySet<string> = new Set(['PUBLISHED', 'VERIFIED', 'DISPUTED']);

export function isDisputableIssueStatus(raw: unknown): boolean {
  return typeof raw === 'string' && DISPUTABLE_ISSUE_STATUSES.has(raw);
}

/**
 * Issue status to restore when the last OPEN proposal is resolved and the global
 * DISPUTED materialization is cleared. Nothing in the app ever writes VERIFIED
 * (verification is tracked in `verificationLevel`), so every disputable issue was
 * PUBLISHED before `disputeIssue` flipped it.
 */
export function statusAfterDisputesCleared(): 'PUBLISHED' {
  return 'PUBLISHED';
}

/** Read model row for an OPEN proposal shown to a resolver (no proposer identity). */
export interface OpenDisputeProposal {
  id: string;
  kind: DisputeKindValue;
  reason: string;
  suggestedRevision: string | null;
  createdAt: Date;
}

/** Input shape for a constructive dispute proposal (all optional for back-compat). */
export interface DisputeProposalInputShape {
  kind?: string;
  suggestedRevision?: string;
}

export interface NormalizedDisputeProposal {
  kind: DisputeKindValue;
  suggestedRevision?: string;
}

export const DISPUTE_SUGGESTION_MAX = 2000;

/** Normalize + validate a proposal outside the action to keep the action's
 * McCabe complexity inside the clean-code budget. */
export function normalizeDisputeProposal(
  proposal?: DisputeProposalInputShape,
): NormalizedDisputeProposal | { error: string } {
  const kind = normalizeDisputeKind(proposal?.kind);
  const text =
    typeof proposal?.suggestedRevision === 'string' ? proposal.suggestedRevision.trim() : '';
  if (text.length > DISPUTE_SUGGESTION_MAX) {
    return { error: `Suggested revision must be at most ${DISPUTE_SUGGESTION_MAX} characters` };
  }
  return { kind, suggestedRevision: text.length > 0 ? text : undefined };
}

/** Unknown/drifted statuses fail open to OPEN. Rationale: the app only ever
 * writes the three enum members, so an unknown value means manual DB drift;
 * counting it as open preserves the DISPUTED ⇔ hasOpenProposals invariant
 * (a DISPUTED issue with zero open proposals would look like a bug), while
 * the row is still counted in `total` either way so nothing vanishes. */
export function normalizeDisputeProposalStatus(raw: unknown): DisputeProposalStatusValue {
  return typeof raw === 'string' &&
    (DISPUTE_PROPOSAL_STATUSES as readonly string[]).includes(raw)
    ? (raw as DisputeProposalStatusValue)
    : 'OPEN';
}
