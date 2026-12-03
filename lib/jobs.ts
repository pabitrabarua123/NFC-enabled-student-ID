import { randomUUID } from "node:crypto";
import { sendAppEmail } from "@/lib/app-mail";
import type { Prisma } from "@/generated/prisma/client";
import { snapshotSchema } from "@/lib/card";
import { renderStoredCard } from "@/lib/card-assets";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { putAsset, removeAssets } from "@/lib/storage";
import { formatFee } from "@/lib/validation";

const MAX_ATTEMPTS = 5;
const LEASE_DURATION = 120_000;

const jobInclude = {
  payment: { include: { student: { include: { school: true } } } },
  cardIssue: { include: { template: true } },
} satisfies Prisma.JobInclude;

type ClaimedJob = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

async function claimJob(): Promise<ClaimedJob | undefined> {
  const now = new Date();
  const ready = {
    OR: [
      { status: "PENDING" as const, availableAt: { lte: now } },
      { status: "RUNNING" as const, leaseUntil: { lte: now } },
    ],
  };

  await db().job.updateMany({
    where: { ...ready, attempts: { gte: MAX_ATTEMPTS } },
    data: { status: "FAILED", leaseUntil: null, leaseToken: null, lastError: "Retry limit reached" },
  });

  const candidate = await db().job.findFirst({ where: ready, orderBy: { availableAt: "asc" } });
  if (!candidate) return;

  const leaseToken = randomUUID();
  const claimed = await db().job.updateMany({
    where: { ...ready, id: candidate.id, attempts: candidate.attempts },
    data: {
      status: "RUNNING",
      attempts: { increment: 1 },
      leaseToken,
      leaseUntil: new Date(now.getTime() + LEASE_DURATION),
    },
  });
  if (!claimed.count) return;
  return (await db().job.findFirst({ where: { id: candidate.id, leaseToken, status: "RUNNING" }, include: jobInclude })) ?? undefined;
}

async function sendPaymentEmail(job: ClaimedJob) {
  const { student, amount, currency } = job.payment;
  const statusUrl = appUrl(`/s/${student.school.slug}/status`);
  await sendAppEmail({
    to: student.email,
    subject: "Your student ID payment is confirmed",
    text: `We received your payment of ${formatFee(amount, currency)} for your student ID. We’re preparing your card for printing.\n\nTrack your card: ${statusUrl}`,
    messageId: `<payment-${job.id}@${new URL(statusUrl).hostname}>`,
  });
}

export async function processNextJob(): Promise<boolean> {
  const job = await claimJob();
  if (!job) return false;

  const lease = { id: job.id, leaseToken: job.leaseToken, status: "RUNNING" as const };
  try {
    let printKey: string | undefined;
    if (job.kind === "RENDER_CARD") {
      const issue = job.cardIssue;
      const png = await renderStoredCard(snapshotSchema.parse(issue.snapshot), issue.template);
      const revision = issue.renderVersion ? `-v${issue.renderVersion}` : "";
      printKey = `schools/${job.payment.student.schoolId}/print/${issue.id}${revision}.png`;
      await putAsset(printKey, png, "image/png", true);
    } else {
      await sendPaymentEmail(job);
    }

    const finished = await db().$transaction(async (tx) => {
      const result = await tx.job.updateMany({
        where: lease,
        data: { status: "DONE", leaseUntil: null, leaseToken: null, lastError: null },
      });
      if (result.count && printKey) {
        const written = await tx.cardIssue.updateMany({
          where: { id: job.cardIssueId, renderVersion: job.cardIssue.renderVersion },
          data: { printKey },
        });
        if (!written.count) throw new Error("Card changed after the render job was claimed");
      }
      return result.count;
    });
    if (!finished && printKey) {
      const issue = await db().cardIssue.findUnique({ where: { id: job.cardIssueId }, select: { renderVersion: true } });
      if (issue?.renderVersion !== job.cardIssue.renderVersion) await removeAssets([printKey]);
    }
  } catch (error) {
    console.error("Student ID job failed", job.kind, job.id, error instanceof Error ? error.name : "Error");
    await db().job.updateMany({
      where: lease,
      data: {
        status: job.attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
        availableAt: new Date(Date.now() + 5_000 * 2 ** (job.attempts - 1)),
        leaseUntil: null,
        leaseToken: null,
        lastError: error instanceof Error ? error.name : "Error",
      },
    });
  }
  return true;
}
