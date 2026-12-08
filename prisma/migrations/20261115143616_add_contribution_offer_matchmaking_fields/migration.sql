-- Additive: contribution offer matchmaking taxonomy (plan-2026-05-contribution-matchmaking-fields).
-- Two new enum types + two nullable columns. No existing column or row is rewritten, no backfill,
-- no index changes. NULL means "not specified" (set-once via UI; see plan for the clear-path decision).
-- Mirrors the ContributionType Prisma-enum precedent and the frozen zod vocabularies in
-- src/lib/validations/contribute.ts.

-- CreateEnum
CREATE TYPE "ContributionTargetAudience" AS ENUM ('INDIVIDUALS', 'COMMUNITIES', 'NGOS', 'SCHOOLS', 'PUBLIC_INSTITUTIONS', 'BUSINESSES', 'POLICYMAKERS', 'RESEARCHERS', 'OTHER');

-- CreateEnum
CREATE TYPE "ContributionImpactType" AS ENUM ('DIRECT_SERVICE', 'CAPACITY_BUILDING', 'SYSTEMIC_CHANGE', 'AWARENESS_RAISING', 'RESEARCH_DOCUMENTATION', 'NETWORK_BUILDING', 'POLICY_INFLUENCE', 'RESOURCE_CREATION', 'OTHER');

-- AlterTable
ALTER TABLE "ContributionOffer" ADD COLUMN     "impactType" "ContributionImpactType",
ADD COLUMN     "targetAudience" "ContributionTargetAudience";
