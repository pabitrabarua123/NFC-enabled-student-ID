import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { db } from "@/lib/db";
import { prepareInquiryInvitation, schoolOnboardingDefaults } from "@/lib/inquiry-onboarding";

test("inquiry onboarding claims one school, preserves slug isolation, and retries against the same school", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const prisma = db();
  const suffix = randomUUID().slice(0, 8);
  const name = `École Test ${suffix}`;
  const base = `ecole-test-${suffix}`;
  const actor = randomUUID();
  const email = `contact-${suffix}@example.com`;
  const existingSchool = await prisma.school.create({
    data: { name, slug: base, feeAmount: 900, feeCurrency: "usd" },
  });
  const inquiry = await prisma.schoolInquiry.create({
    data: { schoolName: name, schoolKey: name.toLowerCase(), fullName: "Test Contact", email },
  });
  t.after(async () => {
    try {
      const row = await prisma.schoolInquiry.findUnique({ where: { id: inquiry.id }, select: { schoolId: true } });
      await prisma.schoolInquiry.delete({ where: { id: inquiry.id } });
      const ids = { in: row?.schoolId ? [row.schoolId, existingSchool.id] : [existingSchool.id] };
      await prisma.schoolAudit.deleteMany({ where: { schoolId: ids } });
      await prisma.staffMembership.deleteMany({ where: { schoolId: ids } });
      await prisma.cardTemplate.deleteMany({ where: { schoolId: ids } });
      await prisma.department.deleteMany({ where: { schoolId: ids } });
      await prisma.school.deleteMany({ where: { id: ids } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const outcomes = await Promise.all([
    prepareInquiryInvitation(inquiry.id, actor),
    prepareInquiryInvitation(inquiry.id, actor),
  ]);
  const claim = outcomes.find((outcome) => outcome?.invitation)?.invitation;
  assert.ok(claim);
  assert.match(outcomes.find((outcome) => outcome?.error)?.error ?? "", /being sent/);
  assert.equal(claim.schoolSlug, `${base}-${inquiry.id.slice(0, 8)}`);
  assert.equal(claim.email, email);
  const created = await prisma.school.findUniqueOrThrow({
    where: { slug: claim.schoolSlug }, include: { departments: true, templates: true, audit: true },
  });
  assert.equal(created.name, name);
  assert.equal(created.active, true);
  assert.equal(created.feeAmount, schoolOnboardingDefaults.feeAmount);
  assert.equal(created.feeCurrency, schoolOnboardingDefaults.feeCurrency);
  assert.deepEqual(created.departments.map(({ name }) => name), [schoolOnboardingDefaults.department]);
  assert.equal(created.templates.length, 1);
  assert.ok(created.templates[0].publishedAt);
  assert.deepEqual(created.audit.map(({ action, actorUserId }) => [action, actorUserId]), [["CREATE_SCHOOL", actor]]);
  assert.equal(await prisma.staffMembership.count({ where: { schoolId: existingSchool.id } }), 0);

  await prisma.schoolInquiry.update({ where: { id: inquiry.id }, data: { invitationLeaseUntil: null } });
  const retry = await prepareInquiryInvitation(inquiry.id, actor);
  assert.equal(retry?.invitation?.schoolSlug, claim.schoolSlug);
  assert.equal(await prisma.school.count({ where: { name } }), 2);

  await prisma.staffMembership.create({
    data: { schoolId: created.id, email, role: "SCHOOL_ADMIN", invitedAt: new Date() },
  });
  assert.deepEqual(await prepareInquiryInvitation(inquiry.id, actor), { message: "The invitation has already been sent." });
});
