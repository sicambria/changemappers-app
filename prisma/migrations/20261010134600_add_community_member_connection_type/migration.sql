-- Add COMMUNITY_MEMBER to the ConnectionType enum (additive: no data loss, no rewrite).
-- Aligns the Prisma enum with the already-shipped zod schema in
-- src/app/actions/connection.ts and the UI (ConnectionRequestButton,
-- ConnectionRequestsList), which accept COMMUNITY_MEMBER today. Without this value
-- a live COMMUNITY_MEMBER request fails at the DB layer with a runtime enum rejection.
ALTER TYPE "ConnectionType" ADD VALUE 'COMMUNITY_MEMBER';
