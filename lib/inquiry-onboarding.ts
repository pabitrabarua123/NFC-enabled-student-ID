import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { demoLayout } from "@/lib/card-layout";
import { db } from "@/lib/db";

export const schoolOnboardingDefaults = {
  feeAmount: 500,
  feeCurrency: "usd",
  department: "General",
} as const;

const slugLimit = 65;
const invitationLeaseMs = 2 * 60_000;

async function createInquirySchool(tx: Prisma.TransactionClient, inquiry: { id: string; schoolName: string }, actorUserId: string) {
  const prefix = inquiry.schoolName.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const base = prefix || `school-${inquiry.id.slice(0, 8)}`;
  const candidate = (suffix: string) => base.slice(0, slugLimit - suffix.length).replace(/-+$/g, "") + suffix;
  const { feeAmount, feeCurrency, department } = schoolOnboardingDefaults;

  for (const suffix of ["", `-${inquiry.id.slice(0, 8)}`, `-${randomUUID().slice(0, 8)}`]) {
    const [school] = await tx.school.createManyAndReturn({
      data: [{ name: inquiry.schoolName, slug: candidate(suffix), feeAmount, feeCurrency }],
      skipDuplicates: true,
      select: { id: true, slug: true, active: true },
    });
    if (!school) continue;

    await tx.department.create({ data: { schoolId: school.id, name: department } });
    await tx.cardTemplate.create({
      data: { schoolId: school.id, version: 1, layout: demoLayout, publishedAt: new Date() },
    });
    await tx.schoolAudit.create({
      data: {
        schoolId: school.id, actorUserId, subjectId: school.id, action: "CREATE_SCHOOL",
        detail: { inquiryId: inquiry.id },
      },
    });
    await tx.schoolInquiry.update({ where: { id: inquiry.id }, data: { schoolId: school.id } });
    return school;
  }
  throw new Error("Could not allocate a slug for the inquiry");
}

export async function prepareInquiryInvitation(id: string, actorUserId: string) {
  return db().$transaction(async (tx) => {
    // Serialize school creation and invitation claims for this inquiry.
    await tx.$queryRaw`SELECT id FROM "student_id"."SchoolInquiry" WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    const inquiry = await tx.schoolInquiry.findUnique({
      where: { id },
      include: { school: { select: { id: true, slug: true, active: true } } },
    });
    if (!inquiry) return null;
    const contactEmail = inquiry.email.trim().toLowerCase();
    const school = inquiry.school ?? await createInquirySchool(tx, inquiry, actorUserId);
    if (!school.active) return { error: "Enable the school before inviting its School Admin." };

    const membership = await tx.staffMembership.findUnique({
      where: { schoolId_email: { schoolId: school.id, email: contactEmail } },
      select: { invitedAt: true, role: true },
    });
    if (membership?.role === "SCHOOL_ADMIN" && membership.invitedAt) return { message: "The invitation has already been sent." };

    const now = new Date();
    if (inquiry.invitationLeaseUntil && inquiry.invitationLeaseUntil > now) {
      return { error: "An invitation is being sent. Refresh shortly to check its status." };
    }

    const leaseUntil = new Date(now.getTime() + invitationLeaseMs);
    await tx.schoolInquiry.update({ where: { id }, data: { invitationLeaseUntil: leaseUntil } });
    return { invitation: { schoolSlug: school.slug, email: contactEmail, leaseUntil } };
  });
}
