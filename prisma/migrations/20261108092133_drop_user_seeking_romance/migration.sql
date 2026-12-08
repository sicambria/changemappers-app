-- intentional: drop dead User.seekingRomance column per owner decision 2026-10-27 (docs/decisions/2026-10-seeking-romance-drop.md, roadmap §9 user-seeking-romance-column-unused); zero readers/writers verified in src; contract step of expand-contract, no backfill (field never written)
ALTER TABLE "User" DROP COLUMN "seekingRomance";
