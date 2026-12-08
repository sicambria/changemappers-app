-- Add profile help texts, Calendly scheduling link, and email-visibility opt-in
ALTER TABLE "User" ADD COLUMN "canHelpWith" TEXT,
ADD COLUMN "lookingForHelp" TEXT,
ADD COLUMN "calendlyUrl" TEXT,
ADD COLUMN "showEmail" BOOLEAN NOT NULL DEFAULT false;
