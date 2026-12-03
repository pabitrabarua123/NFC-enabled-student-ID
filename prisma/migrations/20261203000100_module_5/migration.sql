ALTER TABLE "student_id"."CardIssue"
    ADD COLUMN "nfcSerial" VARCHAR(64),
    ADD CONSTRAINT "CardIssue_nfcSerial_format" CHECK ("nfcSerial" IS NULL OR "nfcSerial" ~ '^([0-9A-F]{2}){1,32}$');

CREATE UNIQUE INDEX "CardIssue_nfcSerial_key" ON "student_id"."CardIssue"("nfcSerial");

CREATE TYPE "student_id"."VerificationMethod" AS ENUM ('MANUAL', 'NFC');

CREATE TYPE "student_id"."VerificationOutcome" AS ENUM ('ACTIVE', 'AWAITING_PICKUP', 'EXPIRED', 'REVOKED', 'INVALID_UID');

CREATE TABLE "student_id"."CardVerification" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "guardUserId" UUID NOT NULL,
    "guardEmail" TEXT NOT NULL,
    "cardIssueId" UUID,
    "uid" VARCHAR(10),
    "method" "student_id"."VerificationMethod" NOT NULL,
    "outcome" "student_id"."VerificationOutcome" NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CardVerification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CardVerification_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CardVerification_cardIssueId_fkey" FOREIGN KEY ("cardIssueId") REFERENCES "student_id"."CardIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "CardVerification_schoolId_checkedAt_idx" ON "student_id"."CardVerification"("schoolId", "checkedAt");
CREATE INDEX "CardVerification_cardIssueId_idx" ON "student_id"."CardVerification"("cardIssueId");
