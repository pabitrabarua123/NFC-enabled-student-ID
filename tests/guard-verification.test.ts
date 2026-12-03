import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { CardStatus } from "@/generated/prisma/enums";
import { updateCardIssuance } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { guardPortraitKey, verificationOutcome, verifyCardForGuard } from "@/lib/guard-verification";
import { normalizeNfcSerial } from "@/lib/nfc-serial";

test("Web NFC serials preserve all bytes and normalize only explicit hex representations", () => {
  for (const value of ["00-04-a1-88", "00:04:A1:88", "0004a188"]) {
    assert.equal(normalizeNfcSerial(value), "0004A188");
  }
  for (const value of ["", "0x04A1", "0:04:AA", "04-01:AA", "04::AA", "0123456789ABC", "FF".repeat(33), 1234]) {
    assert.equal(normalizeNfcSerial(value), null);
  }
});

test("verification denies all outcomes except an active, unexpired card", () => {
  const today = new Date("2026-12-03T22:00Z");
  const expired = new Date("2026-12-02");
  assert.equal(verificationOutcome({ status: "ACTIVATED", expiresOn: new Date("2026-12-03") }, today), "ACTIVE");
  assert.equal(verificationOutcome({ status: "ACTIVATED", expiresOn: expired }, today), "EXPIRED");
  assert.equal(verificationOutcome({ status: "REVOKED", expiresOn: expired }, today), "REVOKED");
  for (const status of ["PRINTED", "UID_ASSIGNED", "AWAITING_PICKUP"] as const) {
    assert.equal(verificationOutcome({ status, expiresOn: null }, today), "AWAITING_PICKUP");
  }
  assert.equal(verificationOutcome(null, today), "INVALID_UID");
});

test("manual and serial checks enforce school and role scope and record an audit", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const prisma = db();
  const schoolIds = [randomUUID(), randomUUID()];
  const seed = schoolIds[0].slice(0, 8);
  const uidPrefix = String(Number.parseInt(seed, 16) % 100_000).padStart(5, "0");

  t.after(async () => {
    try {
      const where = { schoolId: { in: schoolIds } };
      await prisma.cardVerification.deleteMany({ where });
      await prisma.schoolAudit.deleteMany({ where });
      await prisma.cardIssue.deleteMany({ where: { student: where } });
      await prisma.student.deleteMany({ where });
      await prisma.staffMembership.deleteMany({ where });
      await prisma.cardTemplate.deleteMany({ where });
      await prisma.department.deleteMany({ where });
      await prisma.school.deleteMany({ where: { id: { in: schoolIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const scopes = await Promise.all(schoolIds.map(async (schoolId, index) => {
    await prisma.school.create({
      data: { id: schoolId, slug: `guard-${seed}-${index}`, name: "Guard Test Academy", feeAmount: 500, feeCurrency: "usd" },
    });
    const guard = { schoolId, accountId: randomUUID(), email: `guard-${index}@example.com` };
    await prisma.staffMembership.create({
      data: { schoolId, role: "SECURITY_GUARD", authUserId: guard.accountId, email: guard.email },
    });
    return guard;
  }));
  const [guard, otherGuard] = scopes;
  const department = await prisma.department.create({ data: { schoolId: guard.schoolId, name: "Engineering" } });
  const template = await prisma.cardTemplate.create({ data: { schoolId: guard.schoolId, version: 1, layout: {} } });

  async function card(index: number, status: CardStatus, expiresOn: Date | null = null) {
    const name = `Test Student ${index}`;
    const registration = `STUDENT-${index}`;
    const student = await prisma.student.create({
      data: {
        schoolId: guard.schoolId, userId: randomUUID(), departmentId: department.id,
        registrationNumber: registration, email: `student-${index}@example.com`, fullName: name, status: "PAID",
      },
    });
    return prisma.cardIssue.create({
      data: {
        studentId: student.id, templateId: template.id, uid: `0${uidPrefix}${String(index).padStart(4, "0")}`,
        nfcSerial: `00${seed.toUpperCase()}0${index}`, status, expiresOn, activatedAt: status === "ACTIVATED" ? new Date() : null,
        snapshot: {
          fullName: name, registrationNumber: registration, department: department.name, school: "Guard Test Academy",
          photoKey: `student-${index}.jpg`, signatureKey: `signature-${index}.png`,
        },
      },
    });
  }

  const [active, waiting, expired, revoked] = await Promise.all([
    card(1, "ACTIVATED"), card(2, "AWAITING_PICKUP"), card(3, "ACTIVATED", new Date("2000-01-01")), card(4, "REVOKED"),
  ]);
  const verified = await verifyCardForGuard(guard, "MANUAL", active.uid);
  assert.equal(verified?.outcome, "ACTIVE");
  assert.deepEqual(verified?.student, { name: "Test Student 1", registration: "STUDENT-1", department: "Engineering" });
  assert.ok(verified);
  assert.equal(await guardPortraitKey(guard, verified.id), "student-1.jpg");
  assert.equal(await guardPortraitKey(otherGuard, verified.id), null);
  assert.equal(await guardPortraitKey({ ...guard, accountId: randomUUID() }, verified.id), null);

  const scan = (serial: string | null) => serial?.match(/../g)?.join("-").toLowerCase() ?? "";
  assert.equal((await verifyCardForGuard(guard, "NFC", scan(active.nfcSerial)))?.outcome, "ACTIVE");
  assert.equal((await verifyCardForGuard(guard, "MANUAL", waiting.uid))?.outcome, "AWAITING_PICKUP");
  assert.equal((await verifyCardForGuard(guard, "MANUAL", expired.uid))?.outcome, "EXPIRED");
  assert.equal((await verifyCardForGuard(guard, "NFC", revoked.nfcSerial))?.outcome, "REVOKED");
  assert.equal((await verifyCardForGuard(guard, "MANUAL", "123"))?.outcome, "INVALID_UID");
  assert.equal((await verifyCardForGuard(guard, "NFC", active.uid))?.outcome, "INVALID_UID");
  const mismatch = await verifyCardForGuard(otherGuard, "MANUAL", active.uid);
  assert.equal(mismatch?.outcome, "INVALID_UID");
  assert.equal(mismatch?.student, null);
  assert.equal(mismatch?.uid, null);
  assert.equal(await verifyCardForGuard({ ...guard, accountId: otherGuard.accountId }, "MANUAL", active.uid), null);

  const audit = await prisma.cardVerification.findMany({ where: { schoolId: guard.schoolId } });
  assert.equal(audit.length, 7);
  assert.ok(audit.every((row) => row.guardEmail === guard.email && row.guardUserId === guard.accountId));
  assert.equal(audit.filter((row) => row.method === "NFC").length, 3);
  assert.equal(await prisma.cardVerification.count({ where: { schoolId: otherGuard.schoolId, outcome: "INVALID_UID", cardIssueId: null } }), 1);
  await prisma.cardVerification.update({ where: { id: verified.id }, data: { checkedAt: new Date("2000-01-01") } });
  assert.equal(await guardPortraitKey(guard, verified.id), null);

  function binding(uid: string | null, serial: string | null) {
    const fields = new FormData();
    for (const [key, value] of Object.entries({ intent: "uid", uid, nfcSerial: serial, revision: "0", renderVersion: "0" })) {
      fields.set(key, value ?? "");
    }
    return fields;
  }
  const operator = randomUUID();
  assert.match((await updateCardIssuance(waiting.id, operator, binding(waiting.uid, revoked.nfcSerial))).error ?? "", /serial is already assigned/);
  assert.ok((await updateCardIssuance(active.id, operator, binding(active.uid, `01${seed}FF`))).message);
  assert.equal((await verifyCardForGuard(guard, "MANUAL", active.uid))?.outcome, "AWAITING_PICKUP");
  assert.equal((await verifyCardForGuard(guard, "NFC", active.nfcSerial))?.outcome, "INVALID_UID");
  const updated = await prisma.cardIssue.findUniqueOrThrow({ where: { id: active.id } });
  assert.equal(updated.activatedAt, null);

  await prisma.school.update({ where: { id: guard.schoolId }, data: { active: false } });
  assert.equal(await verifyCardForGuard(guard, "MANUAL", active.uid), null);
});
