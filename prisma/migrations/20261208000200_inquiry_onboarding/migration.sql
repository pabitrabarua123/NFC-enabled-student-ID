ALTER TABLE "student_id"."SchoolInquiry"
    ADD COLUMN "schoolId" UUID,
    ADD COLUMN "invitationLeaseUntil" TIMESTAMP(3);

CREATE UNIQUE INDEX "SchoolInquiry_schoolId_key" ON "student_id"."SchoolInquiry"("schoolId");

ALTER TABLE "student_id"."SchoolInquiry"
    ADD CONSTRAINT "SchoolInquiry_schoolId_fkey" FOREIGN KEY ("schoolId")
    REFERENCES "student_id"."School"("id") ON DELETE SET NULL ON UPDATE CASCADE;
