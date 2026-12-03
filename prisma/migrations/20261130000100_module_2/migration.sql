-- CreateEnum
CREATE TYPE "student_id"."StaffRole" AS ENUM ('SCHOOL_ADMIN', 'DEPARTMENT_ADMIN', 'SECURITY_GUARD');

-- CreateEnum
CREATE TYPE "student_id"."SchoolAuditAction" AS ENUM ('EDIT_STUDENT', 'INVITE_STAFF', 'PUBLISH_TEMPLATE');

-- AlterTable
ALTER TABLE "student_id"."CardIssue" ADD COLUMN     "renderVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "student_id"."StaffMembership" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "student_id"."StaffRole" NOT NULL,
    "departmentId" UUID,
    "authUserId" UUID,
    "invitedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffMembership_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StaffMembership_department_scope" CHECK (("role" = 'DEPARTMENT_ADMIN') = ("departmentId" IS NOT NULL))
);

-- CreateTable
CREATE TABLE "student_id"."SchoolAudit" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "actorUserId" UUID NOT NULL,
    "action" "student_id"."SchoolAuditAction" NOT NULL,
    "subjectId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffMembership_schoolId_email_key" ON "student_id"."StaffMembership"("schoolId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "StaffMembership_schoolId_authUserId_key" ON "student_id"."StaffMembership"("schoolId", "authUserId");

-- CreateIndex
CREATE INDEX "SchoolAudit_schoolId_createdAt_idx" ON "student_id"."SchoolAudit"("schoolId", "createdAt");

-- AddForeignKey
ALTER TABLE "student_id"."StaffMembership" ADD CONSTRAINT "StaffMembership_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."StaffMembership" ADD CONSTRAINT "StaffMembership_schoolId_departmentId_fkey" FOREIGN KEY ("schoolId", "departmentId") REFERENCES "student_id"."Department"("schoolId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."SchoolAudit" ADD CONSTRAINT "SchoolAudit_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
