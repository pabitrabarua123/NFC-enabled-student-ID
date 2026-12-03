import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { cardExpired, cardStatusLabel, updateCardIssuance } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { activateDepartmentCard, findDepartmentCard } from "@/lib/department-activation";
import { requestCardReplacement, reviewCardReplacement } from "@/lib/replacements";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

test("card expiry includes its entire UTC date and revocation takes precedence", () => {
  const expiresOn = new Date("2026-12-02");
  assert.equal(cardExpired(expiresOn, new Date("2026-12-02T23:59:59.999Z")), false);
  assert.equal(cardExpired(expiresOn, new Date("2026-12-03T00:00:00.000Z")), true);
  assert.equal(cardExpired(null), false);
  assert.equal(cardStatusLabel({ status: "REVOKED", expiresOn: new Date("2020-01-01") }), "Revoked");
});

test("department activation and replacement enforce scope, concurrent submissions, and historical UIDs", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const prisma = db();
  const schoolId = randomUUID();
  const studentUserId = randomUUID();
  const departmentAdminId = randomUUID();
  const platformAdminId = randomUUID();
  const suffix = schoolId.slice(0, 8);
  const originalUid = "09" + String(Number.parseInt(suffix, 16) % 100_000_000).padStart(8, "0");
  const replacementUid = "19" + originalUid.slice(2);

  t.after(async () => {
    const studentScope = { student: { schoolId } };
    try {
      await prisma.schoolAudit.deleteMany({ where: { schoolId } });
      await prisma.replacementRequest.deleteMany({ where: studentScope });
      await prisma.job.deleteMany({ where: { cardIssue: studentScope } });
      await prisma.cardIssue.deleteMany({ where: studentScope });
      await prisma.payment.deleteMany({ where: studentScope });
      await prisma.student.deleteMany({ where: { schoolId } });
      await prisma.staffMembership.deleteMany({ where: { schoolId } });
      await prisma.cardTemplate.deleteMany({ where: { schoolId } });
      await prisma.department.deleteMany({ where: { schoolId } });
      await prisma.school.deleteMany({ where: { id: schoolId } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const school = await prisma.school.create({
    data: { id: schoolId, slug: `lifecycle-${suffix}`, name: "Lifecycle Academy", feeAmount: 500, feeCurrency: "usd" },
  });
  const engineering = await prisma.department.create({ data: { schoolId, name: "Engineering" } });
  const science = await prisma.department.create({ data: { schoolId, name: "Science" } });
  const template = await prisma.cardTemplate.create({ data: { schoolId, version: 1, layout: {}, publishedAt: new Date() } });
  const latestTemplate = await prisma.cardTemplate.create({ data: { schoolId, version: 2, layout: {}, publishedAt: new Date() } });
  const student = await prisma.student.create({
    data: {
      schoolId, userId: studentUserId, departmentId: engineering.id, registrationNumber: "ST-100", email: "student@example.com",
      fullName: "Test Student", status: "PAID", photoKey: "sample.jpg", signatureKey: "sample.png", templateId: template.id,
    },
  });
  const payment = await prisma.payment.create({ data: { studentId: student.id, amount: 500, currency: "usd", paidAt: new Date() } });
  const original = await prisma.cardIssue.create({
    data: {
      studentId: student.id, templateId: template.id, status: "AWAITING_PICKUP", uid: originalUid, expiresOn: new Date("2000-01-01"),
      snapshot: {
        fullName: student.fullName, registrationNumber: student.registrationNumber, school: school.name, department: engineering.name,
        photoKey: student.photoKey, signatureKey: student.signatureKey,
      },
    },
  });
  await prisma.staffMembership.create({
    data: { schoolId, role: "DEPARTMENT_ADMIN", email: "engineering@example.com", departmentId: engineering.id, authUserId: departmentAdminId },
  });
  const scope = { schoolId, departmentId: engineering.id, accountId: departmentAdminId };
  const wrongDepartment = { ...scope, departmentId: science.id };
  const unrelatedAccount = { ...scope, accountId: randomUUID() };
  assert.equal(await findDepartmentCard(wrongDepartment, { uid: originalUid }), null);
  assert.equal(await findDepartmentCard(unrelatedAccount, { id: original.id }), null);
  assert.match((await activateDepartmentCard(wrongDepartment, originalUid, original.id, 0)).error ?? "", /No matching card/);
  assert.match((await activateDepartmentCard(scope, originalUid, original.id, 0)).error ?? "", /unexpired/);
  await prisma.cardIssue.update({ where: { id: original.id }, data: { expiresOn: null } });

  const activation = await Promise.all([0, 0].map((revision) => activateDepartmentCard(scope, originalUid, original.id, revision)));
  assert.equal(activation.filter((result) => result.message).length, 1);
  assert.match((await activateDepartmentCard(scope, originalUid, original.id, 0)).error ?? "", /already activated/);
  assert.equal(await prisma.schoolAudit.count({ where: { subjectId: original.id, action: "ACTIVATE_CARD", actorUserId: departmentAdminId } }), 1);

  const reason = form({ reason: "Card damaged" });
  const submissions = await Promise.all([
    requestCardReplacement(schoolId, studentUserId, original.id, reason),
    requestCardReplacement(schoolId, studentUserId, original.id, reason),
  ]);
  assert.equal(submissions.filter((result) => result.error === undefined).length, 1);
  assert.match(submissions.find((result) => result.error)?.error ?? "", /awaiting review/);
  assert.equal((await prisma.cardIssue.findUniqueOrThrow({ where: { id: original.id } })).status, "ACTIVATED");
  const firstRequest = await prisma.replacementRequest.findFirstOrThrow({ where: { studentId: student.id } });
  assert.equal((await reviewCardReplacement(firstRequest.id, platformAdminId, form({ decision: "DECLINED", note: "Card can be collected" }))).error, undefined);
  assert.equal((await prisma.cardIssue.findUniqueOrThrow({ where: { id: original.id } })).status, "ACTIVATED");

  assert.equal((await requestCardReplacement(schoolId, studentUserId, original.id, reason)).error, undefined);
  const secondRequest = await prisma.replacementRequest.findFirstOrThrow({ where: { studentId: student.id, status: "PENDING" } });
  const approval = form({ decision: "APPROVED", fullName: "Updated Student", registrationNumber: "ST-101", departmentId: science.id, revision: "0" });
  const reviews = await Promise.all([1, 2].map(() => reviewCardReplacement(secondRequest.id, platformAdminId, approval)));
  assert.equal(reviews.filter((result) => result.error === undefined).length, 1);
  assert.match(reviews.find((result) => result.error)?.error ?? "", /already been reviewed/);
  assert.match((await requestCardReplacement(schoolId, studentUserId, original.id, reason)).error ?? "", /current printed card/);

  const issues = await prisma.cardIssue.findMany({ where: { studentId: student.id }, orderBy: { issueNumber: "asc" }, include: { jobs: true } });
  assert.equal(issues.length, 2);
  const [retired, replacement] = issues;
  assert.equal(retired.status, "REVOKED");
  assert.equal(retired.uid, originalUid);
  assert.ok(retired.activatedAt && retired.revokedAt);
  assert.equal(replacement.status, "PAID");
  assert.equal(replacement.uid, null);
  assert.equal(replacement.templateId, latestTemplate.id);
  assert.equal((replacement.snapshot as { department: string }).department, "Science");
  assert.deepEqual(replacement.jobs.map(({ kind, paymentId }) => [kind, paymentId]), [["RENDER_CARD", payment.id]]);
  assert.equal(await prisma.payment.count({ where: { studentId: student.id } }), 1);
  assert.equal(await prisma.schoolAudit.count({ where: { subjectId: secondRequest.id, action: "APPROVE_REPLACEMENT", actorUserId: platformAdminId } }), 1);
  assert.equal(await findDepartmentCard(scope, { uid: originalUid }), null);
  assert.equal(await findDepartmentCard(scope, { id: retired.id }), null);

  await prisma.cardIssue.update({ where: { id: replacement.id }, data: { status: "PRINTED" } });
  const uidForm = (uid: string) => form({ intent: "uid", revision: "0", renderVersion: "0", uid });
  assert.match((await updateCardIssuance(replacement.id, platformAdminId, uidForm(originalUid))).error ?? "", /already assigned/);
  assert.ok((await updateCardIssuance(replacement.id, platformAdminId, uidForm(replacementUid))).message);
});
