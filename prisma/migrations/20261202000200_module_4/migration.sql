ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'ACTIVATE_CARD';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'REQUEST_REPLACEMENT';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'APPROVE_REPLACEMENT';
ALTER TYPE "student_id"."SchoolAuditAction" ADD VALUE 'DECLINE_REPLACEMENT';

ALTER TABLE "student_id"."CardIssue" ADD COLUMN "activatedAt" TIMESTAMP(3);

CREATE TYPE "student_id"."ReplacementStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED');

CREATE TABLE "student_id"."ReplacementRequest" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "originalIssueId" UUID NOT NULL,
    "replacementIssueId" UUID,
    "status" "student_id"."ReplacementStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "decisionNote" TEXT,
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReplacementRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReplacementRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "student_id"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReplacementRequest_originalIssueId_fkey" FOREIGN KEY ("originalIssueId") REFERENCES "student_id"."CardIssue"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ReplacementRequest_replacementIssueId_fkey" FOREIGN KEY ("replacementIssueId") REFERENCES "student_id"."CardIssue"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ReplacementRequest_replacementIssueId_key" ON "student_id"."ReplacementRequest"("replacementIssueId");
CREATE UNIQUE INDEX "ReplacementRequest_one_pending_per_student" ON "student_id"."ReplacementRequest"("studentId") WHERE "status" = 'PENDING';
CREATE INDEX "ReplacementRequest_studentId_createdAt_idx" ON "student_id"."ReplacementRequest"("studentId", "createdAt");
CREATE INDEX "ReplacementRequest_status_createdAt_idx" ON "student_id"."ReplacementRequest"("status", "createdAt");
CREATE INDEX "ReplacementRequest_originalIssueId_idx" ON "student_id"."ReplacementRequest"("originalIssueId");
