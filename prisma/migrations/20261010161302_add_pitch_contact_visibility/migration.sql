-- Add Pitch.contactVisibility (additive: single NOT NULL DEFAULT column, no
-- index, no backfill-dedup; existing rows take MEMBERS_ONLY via the default).
-- Mirrors Community.contactVisibility (ContactVisibility @default(MEMBERS_ONLY)).
ALTER TABLE "Pitch" ADD COLUMN "contactVisibility" "ContactVisibility" NOT NULL DEFAULT 'MEMBERS_ONLY';
