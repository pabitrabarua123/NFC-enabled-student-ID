ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'CREATE_SCHOOL';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'EDIT_SCHOOL';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'EDIT_DEPARTMENT';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'MARK_PRINTED';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'ASSIGN_UID';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'CORRECT_UID';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'MARK_PICKUP';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'REVOKE_CARD';

CREATE TABLE "student_id"."PlatformAdmin" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "authUserId" UUID,
    "invitedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlatformAdmin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformAdmin_email_key" ON "student_id"."PlatformAdmin"("email");
CREATE UNIQUE INDEX "PlatformAdmin_authUserId_key" ON "student_id"."PlatformAdmin"("authUserId");

ALTER TABLE "student_id"."CardIssue"
    ADD COLUMN "lifecycleRevision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "expiresOn" DATE,
    ADD COLUMN "revokedAt" TIMESTAMP(3),
    ADD COLUMN "revocationReason" TEXT,
    ADD CONSTRAINT "CardIssue_uid_format" CHECK ("uid" IS NULL OR "uid" ~ '^[0-9]{10}$') NOT VALID;

ALTER TABLE "student_id"."SchoolAudit" ADD COLUMN "detail" JSONB;
