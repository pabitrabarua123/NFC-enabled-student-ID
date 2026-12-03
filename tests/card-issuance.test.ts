import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { cardFeeInput, formatPaymentAmount, parseCardFee } from "@/lib/card-fee";
import { updateCardIssuance } from "@/lib/card-issuance";
import { db } from "@/lib/db";

test("card fees preserve Stripe minor units for decimal, zero-decimal, and whole-unit currencies", () => {
  assert.deepEqual(parseCardFee("9.25", "usd"), { amount: 925 });
  assert.deepEqual(parseCardFee("600", "jpy"), { amount: 600 });
  assert.deepEqual(parseCardFee("5000", "ugx"), { amount: 500000 });
  assert.ok(parseCardFee("5.50", "ugx").error);
  assert.ok(parseCardFee("9999999999.99", "usd").error);
  assert.equal(cardFeeInput(500000, "ugx"), "5000");
  assert.match(formatPaymentAmount(600, "jpy"), /600 JPY/);
});

test("card updates enforce stale revisions and global UID uniqueness, including revoked cards", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const prisma = db();
  const schoolIds = [randomUUID(), randomUUID()];
  const actor = randomUUID();
  const suffix = randomUUID().slice(0, 8);
  t.after(async () => {
    try {
      await prisma.schoolAudit.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await prisma.cardIssue.deleteMany({ where: { student: { schoolId: { in: schoolIds } } } });
      await prisma.student.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await prisma.cardTemplate.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await prisma.department.deleteMany({ where: { schoolId: { in: schoolIds } } });
      await prisma.school.deleteMany({ where: { id: { in: schoolIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const cards = await Promise.all(schoolIds.map(async (schoolId, index) => {
    await prisma.school.create({
      data: { id: schoolId, slug: `issuance-${suffix}-${index}`, name: "Issuance Test Academy", feeAmount: 500, feeCurrency: "usd" },
    });
    const department = await prisma.department.create({ data: { schoolId, name: "Engineering" } });
    const template = await prisma.cardTemplate.create({ data: { schoolId, version: 1, layout: {} } });
    const student = await prisma.student.create({
      data: { schoolId, userId: randomUUID(), departmentId: department.id, registrationNumber: "00001", email: "fixture@example.com", fullName: "Test Student", status: "PAID" },
    });
    return prisma.cardIssue.create({
      data: { studentId: student.id, templateId: template.id, snapshot: {}, status: "PRINTED", printKey: "test.png" },
    });
  }));

  function fields(intent: string, revision: number, extra: Record<string, string> = {}) {
    const form = new FormData();
    for (const [name, value] of Object.entries({ intent, revision: String(revision), renderVersion: "0", ...extra })) form.set(name, value);
    return form;
  }
  const uid = "000" + String(Number.parseInt(suffix, 16) % 10_000_000).padStart(7, "0");
  const correction = "001" + uid.slice(3);
  assert.match((await updateCardIssuance(cards[0].id, actor, fields("pickup", 0))).error ?? "", /Assign the UID/);
  const outcome = await Promise.all(cards.map((card) => updateCardIssuance(card.id, actor, fields("uid", 0, { uid }))));
  assert.equal(outcome.filter((item) => !!item.message).length, 1);
  assert.ok(outcome.some((item) => item.error?.includes("already assigned")));
  const winner = cards[outcome[0].message ? 0 : 1];
  const other = cards.find((card) => card.id !== winner.id)!;
  assert.match((await updateCardIssuance(winner.id, actor, fields("pickup", 0))).error ?? "", /changed/);

  await prisma.cardIssue.update({ where: { id: winner.id }, data: { status: "ACTIVATED" } });
  assert.ok((await updateCardIssuance(winner.id, actor, fields("uid", 1, { uid: correction }))).message);
  const corrected = await prisma.cardIssue.findUniqueOrThrow({ where: { id: winner.id } });
  assert.equal(corrected.uid, correction);
  assert.equal(corrected.status, "AWAITING_PICKUP");
  assert.ok((await updateCardIssuance(winner.id, actor, fields("revoke", 2, { reason: "Printed card damaged" }))).message);
  assert.match((await updateCardIssuance(other.id, actor, fields("uid", 0, { uid: correction }))).error ?? "", /already assigned/);
  const audit = await prisma.schoolAudit.findMany({ where: { subjectId: winner.id } });
  assert.deepEqual(audit.map((row) => row.action).sort(), ["ASSIGN_UID", "CORRECT_UID", "REVOKE_CARD"]);
  assert.ok(audit.every((row) => row.actorUserId === actor));
});
