-- Additive constructive dispute redesign: typed kind + solution-focused proposal
-- fields on IssueDispute. No existing column or row is rewritten; the new
-- NOT NULL columns carry defaults so existing rows backfill in place and the
-- migration applies cleanly on prod data (no dedup step, no unique).
-- See docs/plans/worktrees/2026-11_IMPROVEMENT_dispute-constructive-redesign.md.

-- CreateEnum
CREATE TYPE "DisputeKind" AS ENUM ('DATA_POINT', 'SCOPE', 'WORDING_FRAMING', 'EVIDENCE_QUALITY', 'BIAS', 'OTHER');

-- CreateEnum
CREATE TYPE "DisputeProposalStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DECLINED');

-- AlterTable (additive columns with defaults/backfill)
ALTER TABLE "IssueDispute" ADD COLUMN "kind" "DisputeKind" NOT NULL DEFAULT 'OTHER';

ALTER TABLE "IssueDispute" ADD COLUMN "suggestedRevision" TEXT;

ALTER TABLE "IssueDispute" ADD COLUMN "proposalStatus" "DisputeProposalStatus" NOT NULL DEFAULT 'OPEN';

-- Derived-status read path: open proposals per issue.
CREATE INDEX "IssueDispute_issueId_proposalStatus_idx" ON "IssueDispute"("issueId", "proposalStatus");
