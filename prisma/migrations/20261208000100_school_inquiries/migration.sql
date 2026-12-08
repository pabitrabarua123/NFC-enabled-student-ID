CREATE TABLE "student_id"."SchoolInquiry" (
    "id" UUID NOT NULL,
    "schoolName" VARCHAR(100) NOT NULL,
    "schoolKey" VARCHAR(100) NOT NULL,
    "fullName" VARCHAR(90) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "message" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SchoolInquiry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SchoolInquiry_email_schoolKey_key" ON "student_id"."SchoolInquiry"("email", "schoolKey");
CREATE INDEX "SchoolInquiry_createdAt_idx" ON "student_id"."SchoolInquiry"("createdAt");
