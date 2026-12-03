import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type Stripe from "stripe";
import { demoLayout } from "@/lib/card";
import { db } from "@/lib/db";
import { fulfillPayment } from "@/lib/payments";

test("Checkout fulfillment remains idempotent under concurrent replay", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const prisma = db();
  const unique = randomUUID();
  const school = await prisma.school.create({ data: { slug: `test-${unique}`, name: "Test School", feeAmount: 500, feeCurrency: "usd" } });
  t.after(async () => {
    try {
      const where = { student: { schoolId: school.id } };
      await prisma.job.deleteMany({ where: { payment: where } });
      await prisma.stripeEvent.deleteMany({ where: { payment: where } });
      await prisma.cardIssue.deleteMany({ where });
      await prisma.payment.deleteMany({ where });
      await prisma.student.deleteMany({ where: { schoolId: school.id } });
      await prisma.cardTemplate.deleteMany({ where: { schoolId: school.id } });
      await prisma.department.deleteMany({ where: { schoolId: school.id } });
      await prisma.school.delete({ where: { id: school.id } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const department = await prisma.department.create({ data: { schoolId: school.id, name: "Science" } });
  const template = await prisma.cardTemplate.create({ data: { schoolId: school.id, version: 1, layout: demoLayout } });
  const student = await prisma.student.create({ data: {
    schoolId: school.id, userId: randomUUID(), departmentId: department.id, fullName: "Test Student",
    email: "test@example.com", registrationNumber: "STU-00001", status: "CONFIRMED",
    photoKey: "photo.jpg", signatureKey: "signature.png", templateId: template.id,
  } });
  const payment = await prisma.payment.create({ data: { studentId: student.id, amount: 500, currency: "usd" } });
  const session = {
    id: `cs_test_${unique}`, amount_total: 500, currency: "usd", client_reference_id: payment.id,
    mode: "payment", payment_status: "paid", metadata: { paymentId: payment.id, attempt: "0" },
  } satisfies Partial<Stripe.Checkout.Session>;

  assert.equal(await fulfillPayment(`bad-${unique}`, { ...session, amount_total: 400 }), false);
  assert.equal(await fulfillPayment(`unpaid-${unique}`, { ...session, payment_status: "unpaid" }), false);
  assert.equal(await fulfillPayment(`old-${unique}`, { ...session, metadata: { ...session.metadata, attempt: "1" } }), false);
  const outcomes = await Promise.all([
    fulfillPayment(`evt-${unique}`, session),
    fulfillPayment(`evt-${unique}`, session),
    fulfillPayment(`another-event-${unique}`, session),
  ]);
  assert.deepEqual(outcomes, [true, true, true]);
  assert.equal(await fulfillPayment(`wrong-session-${unique}`, { ...session, id: "cs_other" }), false);
  assert.equal(await prisma.stripeEvent.count({ where: { paymentId: payment.id } }), 1);
  const saved = await prisma.student.findUniqueOrThrow({ where: { id: student.id }, include: { issues: true, payment: { include: { jobs: true } } } });
  assert.equal(saved.status, "PAID");
  assert.ok(saved.payment?.paidAt);
  assert.equal(saved.issues.length, 1);
  assert.deepEqual(saved.payment?.jobs.map((job) => job.kind).sort(), ["RENDER_CARD", "SEND_PAYMENT_EMAIL"]);

  const recoveredStudent = await prisma.student.create({ data: {
    schoolId: school.id, userId: randomUUID(), departmentId: department.id, fullName: "Checkout Recovery Student",
    email: "recovery@example.com", registrationNumber: "STU-00002", status: "CONFIRMED",
    photoKey: "photo.jpg", signatureKey: "signature.png", templateId: template.id,
  } });
  const recoveredPayment = await prisma.payment.create({ data: {
    studentId: recoveredStudent.id, amount: payment.amount, currency: payment.currency, stripeSessionId: `cs_recovery_${unique}`,
  } });
  const recoveredSession = {
    ...session, id: recoveredPayment.stripeSessionId!, client_reference_id: recoveredPayment.id,
    metadata: { paymentId: recoveredPayment.id, attempt: "0" },
  };
  assert.equal(await fulfillPayment(null, { ...recoveredSession, payment_status: "unpaid" }), false);
  assert.equal(await fulfillPayment(null, recoveredSession), true);
  assert.equal(await fulfillPayment(`late-event-${unique}`, recoveredSession), true);
  assert.equal(await prisma.cardIssue.count({ where: { studentId: recoveredStudent.id } }), 1);
  assert.equal(await prisma.job.count({ where: { paymentId: recoveredPayment.id } }), 2);
  assert.equal(await prisma.stripeEvent.count({ where: { paymentId: recoveredPayment.id } }), 0);
});
