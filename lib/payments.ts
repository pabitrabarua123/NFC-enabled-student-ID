import Stripe from "stripe";
import { z } from "zod";
import { db } from "@/lib/db";
import { appUrl, localDemoService, requiredEnv } from "@/lib/env";
import { snapshotSchema } from "@/lib/card";

let client: Stripe | undefined;
export function stripe() {
  if (!client) {
    const demo = localDemoService();
    client = new Stripe(requiredEnv("STRIPE_SECRET_KEY"), {
      timeout: 10_000,
      maxNetworkRetries: 1,
      ...(demo && { host: demo.hostname, port: Number(demo.port), protocol: "http" as const }),
    });
  }
  return client;
}

export async function checkoutForStudent(studentId: string, slug: string, email: string) {
  const payment = await db().payment.findUniqueOrThrow({ where: { studentId } });
  if (payment.paidAt) return appUrl(`/s/${slug}/status`);

  if (payment.stripeSessionId) {
    const prior = await stripe().checkout.sessions.retrieve(payment.stripeSessionId);
    if (prior.status === "open" && prior.url) return prior.url;
    if (prior.status !== "expired") return appUrl(`/s/${slug}/status?payment=return`);
    await db().payment.updateMany({
      where: { id: payment.id, paidAt: null, stripeSessionId: payment.stripeSessionId },
      data: { attempt: { increment: 1 }, stripeSessionId: null },
    });
  }

  const attempt = await db().payment.findUniqueOrThrow({ where: { id: payment.id } });
  if (attempt.paidAt) return appUrl(`/s/${slug}/status`);
  if (attempt.stripeSessionId) {
    const prior = await stripe().checkout.sessions.retrieve(attempt.stripeSessionId);
    return prior.status === "open" && prior.url ? prior.url : appUrl(`/s/${slug}/status?payment=return`);
  }

  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"],
    client_reference_id: attempt.id,
    metadata: { paymentId: attempt.id, attempt: String(attempt.attempt) },
    customer_email: email,
    success_url: appUrl(`/s/${slug}/status?payment=return`),
    cancel_url: appUrl(`/s/${slug}/status?payment=cancelled`),
    line_items: [{
      quantity: 1,
      price_data: {
        currency: attempt.currency,
        unit_amount: attempt.amount,
        product_data: { name: "Student ID card" },
      },
    }],
  }, { idempotencyKey: `student-id:${attempt.id}:${attempt.attempt}` });

  const reservation = await db().payment.updateMany({
    where: { id: attempt.id, attempt: attempt.attempt, paidAt: null, stripeSessionId: null },
    data: { stripeSessionId: session.id },
  });
  if (!reservation.count) {
    const current = await db().payment.findUniqueOrThrow({ where: { id: attempt.id } });
    if (current.paidAt || current.stripeSessionId !== session.id) {
      return appUrl(`/s/${slug}/status?payment=return`);
    }
  }
  if (!session.url) throw new Error("Checkout session URL is unavailable");
  return session.url;
}

export async function reconcileCheckout(payment: { id: string; stripeSessionId: string | null; paidAt: Date | null }) {
  if (payment.paidAt || !payment.stripeSessionId) return;
  const session = await stripe().checkout.sessions.retrieve(payment.stripeSessionId);
  if (session.status === "complete" && session.client_reference_id === payment.id) {
    await fulfillPayment(null, session);
  }
}

export async function fulfillPayment(
  eventId: string | null,
  session: Pick<Stripe.Checkout.Session, "id" | "mode" | "payment_status" | "client_reference_id" | "amount_total" | "currency" | "metadata">,
) {
  const id = session.metadata?.paymentId;
  if (!id || !z.uuid().safeParse(id).success || session.client_reference_id !== id || session.mode !== "payment" || session.payment_status !== "paid") return false;

  return db().$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id }, include: { student: { include: { school: true, department: true } } } });
    if (!payment || payment.attempt.toString() !== session.metadata?.attempt ||
      (payment.stripeSessionId && payment.stripeSessionId !== session.id) ||
      payment.amount !== session.amount_total || payment.currency !== session.currency) return false;

    if (payment.paidAt) return true;

    const { student } = payment;
    if (student.status !== "CONFIRMED" || !student.templateId) return false;
    const snapshot = snapshotSchema.parse({
      fullName: student.fullName,
      registrationNumber: student.registrationNumber,
      department: student.department.name,
      school: student.school.name,
      photoKey: student.photoKey,
      signatureKey: student.signatureKey,
    });

    const paid = await tx.payment.updateMany({
      where: {
        id, paidAt: null, attempt: payment.attempt,
        OR: [{ stripeSessionId: null }, { stripeSessionId: session.id }],
      },
      data: { paidAt: new Date(), stripeSessionId: session.id },
    });
    if (!paid.count) {
      const current = await tx.payment.findUnique({ where: { id } });
      return Boolean(current?.paidAt && current.stripeSessionId === session.id);
    }

    if (eventId) await tx.stripeEvent.create({ data: { id: eventId, paymentId: id } });
    const confirmed = await tx.student.updateMany({
      where: { id: student.id, status: "CONFIRMED", revision: student.revision },
      data: { status: "PAID", revision: { increment: 1 } },
    });
    if (!confirmed.count) throw new Error("Student changed during payment confirmation");
    const issue = await tx.cardIssue.create({
      data: { studentId: student.id, templateId: student.templateId, snapshot },
    });
    await tx.job.createMany({
      data: [
        { paymentId: id, cardIssueId: issue.id, kind: "RENDER_CARD" },
        { paymentId: id, cardIssueId: issue.id, kind: "SEND_PAYMENT_EMAIL" },
      ],
    });
    return true;
  });
}
