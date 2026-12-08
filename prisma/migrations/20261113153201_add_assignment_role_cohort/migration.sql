-- Additive: cohort targeting for ExperimentalFeatureAssignment (one-table XOR,
-- precedent: NetworkMembership's communityId/childNetworkId XOR). No existing
-- column or row is rewritten other than loosening userId nullability (all
-- existing writers always set userId, so no row violates the new XOR CHECK).
-- NOTE: Prisma cannot express CHECK constraints, so `migrate diff` will never
-- reproduce the two CHECKs below — they live only in this file and must be
-- hand-carried if migrations are ever squashed or baselined.
ALTER TABLE "ExperimentalFeatureAssignment" ADD COLUMN "role" TEXT;

ALTER TABLE "ExperimentalFeatureAssignment" ALTER COLUMN "userId" DROP NOT NULL;

-- Exactly one target per row: a per-user grant (userId set, role NULL) XOR a
-- cohort grant (role set, userId NULL).
ALTER TABLE "ExperimentalFeatureAssignment" ADD CONSTRAINT "ExperimentalFeatureAssignment_target_xor_ck" CHECK (("userId" IS NULL) <> ("role" IS NULL));

-- Cohort vocabulary bound (DB-level mirror of FEATURE_COHORTS in
-- src/lib/experimental-features.ts). Extend the list here and in the allowlist
-- together when a second cohort appears.
ALTER TABLE "ExperimentalFeatureAssignment" ADD CONSTRAINT "ExperimentalFeatureAssignment_role_vocab_ck" CHECK ("role" IS NULL OR "role" IN ('admin'));

-- Dedups cohort grants per slug (Prisma @@unique([featureSlug, role])). Sound
-- alongside the pre-existing (featureSlug, userId) unique because the XOR
-- guarantees the constrained column is non-null on the rows it dedups and
-- Postgres treats NULLs as distinct.
CREATE UNIQUE INDEX "ExperimentalFeatureAssignment_featureSlug_role_key" ON "ExperimentalFeatureAssignment"("featureSlug", "role");

CREATE INDEX "ExperimentalFeatureAssignment_role_idx" ON "ExperimentalFeatureAssignment"("role");
