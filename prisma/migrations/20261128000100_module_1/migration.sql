-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "student_id";

-- CreateEnum
CREATE TYPE "student_id"."RegistrationStatus" AS ENUM ('REGISTERED', 'CONFIRMED', 'PAID');

-- CreateEnum
CREATE TYPE "student_id"."CardStatus" AS ENUM ('PAID', 'PRINTED', 'UID_ASSIGNED', 'AWAITING_PICKUP', 'ACTIVATED', 'REVOKED');

-- CreateEnum
CREATE TYPE "student_id"."JobKind" AS ENUM ('RENDER_CARD', 'SEND_PAYMENT_EMAIL');

-- CreateEnum
CREATE TYPE "student_id"."JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "student_id"."School" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "feeAmount" INTEGER NOT NULL,
    "feeCurrency" VARCHAR(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."Department" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."CardTemplate" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "layout" JSONB NOT NULL,
    "artworkKey" TEXT,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "CardTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."Student" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "departmentId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "registrationNumber" TEXT NOT NULL,
    "photoKey" TEXT,
    "signatureKey" TEXT,
    "templateId" UUID,
    "status" "student_id"."RegistrationStatus" NOT NULL DEFAULT 'REGISTERED',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."Payment" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "stripeSessionId" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."StripeEvent" (
    "id" TEXT NOT NULL,
    "paymentId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StripeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."CardIssue" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "issueNumber" INTEGER NOT NULL DEFAULT 1,
    "status" "student_id"."CardStatus" NOT NULL DEFAULT 'PAID',
    "snapshot" JSONB NOT NULL,
    "printKey" TEXT,
    "uid" VARCHAR(10),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_id"."Job" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "cardIssueId" UUID NOT NULL,
    "kind" "student_id"."JobKind" NOT NULL,
    "status" "student_id"."JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMP(3),
    "leaseToken" UUID,
    "lastError" TEXT,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "School_slug_key" ON "student_id"."School"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Department_schoolId_name_key" ON "student_id"."Department"("schoolId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_schoolId_id_key" ON "student_id"."Department"("schoolId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CardTemplate_schoolId_version_key" ON "student_id"."CardTemplate"("schoolId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Student_schoolId_userId_key" ON "student_id"."Student"("schoolId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Student_schoolId_registrationNumber_key" ON "student_id"."Student"("schoolId", "registrationNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_studentId_key" ON "student_id"."Payment"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_stripeSessionId_key" ON "student_id"."Payment"("stripeSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "CardIssue_uid_key" ON "student_id"."CardIssue"("uid");

-- CreateIndex
CREATE UNIQUE INDEX "CardIssue_studentId_issueNumber_key" ON "student_id"."CardIssue"("studentId", "issueNumber");

-- CreateIndex
CREATE INDEX "Job_status_availableAt_idx" ON "student_id"."Job"("status", "availableAt");

-- CreateIndex
CREATE UNIQUE INDEX "Job_cardIssueId_kind_key" ON "student_id"."Job"("cardIssueId", "kind");

-- AddForeignKey
ALTER TABLE "student_id"."Department" ADD CONSTRAINT "Department_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."CardTemplate" ADD CONSTRAINT "CardTemplate_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Student" ADD CONSTRAINT "Student_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "student_id"."School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Student" ADD CONSTRAINT "Student_schoolId_departmentId_fkey" FOREIGN KEY ("schoolId", "departmentId") REFERENCES "student_id"."Department"("schoolId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Student" ADD CONSTRAINT "Student_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "student_id"."CardTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Payment" ADD CONSTRAINT "Payment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "student_id"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."StripeEvent" ADD CONSTRAINT "StripeEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "student_id"."Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."CardIssue" ADD CONSTRAINT "CardIssue_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "student_id"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."CardIssue" ADD CONSTRAINT "CardIssue_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "student_id"."CardTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Job" ADD CONSTRAINT "Job_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "student_id"."Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_id"."Job" ADD CONSTRAINT "Job_cardIssueId_fkey" FOREIGN KEY ("cardIssueId") REFERENCES "student_id"."CardIssue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
