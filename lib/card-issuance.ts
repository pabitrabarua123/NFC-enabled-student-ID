import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { CardStatus, SchoolAuditAction } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { cardUid } from "@/lib/validation";

export const cardStatusLabels: Record<CardStatus, string> = {
  PAID: "Paid",
  PRINTED: "Printed",
  UID_ASSIGNED: "UID assigned",
  AWAITING_PICKUP: "Awaiting pickup",
  ACTIVATED: "Activated",
  REVOKED: "Revoked",
};

export function utcToday(now = new Date()) {
  return new Date(now.toISOString().slice(0, 10));
}

export function cardExpired(expiresOn: Date | null, now = new Date()) {
  return Boolean(expiresOn && expiresOn < utcToday(now));
}

export function cardStatusLabel(issue: { status: CardStatus; expiresOn: Date | null }) {
  return issue.status !== "REVOKED" && cardExpired(issue.expiresOn)
    ? "Expired" : cardStatusLabels[issue.status];
}

const cardCommand = z.object({
  intent: z.enum(["print", "uid", "pickup", "revoke"]),
  revision: z.coerce.number().int().nonnegative(),
  renderVersion: z.coerce.number().int().nonnegative(),
});

class CardChanged extends Error {}

export async function updateCardIssuance(id: string, actorUserId: string, form: FormData) {
  const command = cardCommand.safeParse(Object.fromEntries(form));
  if (!z.uuid().safeParse(id).success || !command.success) return { error: "Reopen the card before making changes." };
  const { intent, revision, renderVersion } = command.data;
  const issue = await db().cardIssue.findUnique({ where: { id }, include: { student: { select: { schoolId: true } } } });
  if (!issue || issue.lifecycleRevision !== revision || issue.renderVersion !== renderVersion) {
    return { error: "This card changed. Reload the page before updating it." };
  }

  let data: Prisma.CardIssueUpdateManyMutationInput;
  let action: SchoolAuditAction;
  let detail: Prisma.InputJsonObject | undefined;
  switch (intent) {
    case "print":
      if (issue.status !== "PAID" || !issue.printKey) return { error: "A print-ready card image is required before marking the card printed." };
      action = "MARK_PRINTED";
      data = { status: "PRINTED" };
      break;
    case "uid": {
      if (issue.status === "PAID" || issue.status === "REVOKED") return { error: "UIDs can be assigned or corrected on printed cards that are eligible for use." };
      const parsedUid = cardUid.safeParse(form.get("uid"));
      if (!parsedUid.success) return { error: "Enter the factory UID as exactly 10 digits, including any leading zeros." };

      const date = form.get("expiresOn");
      let expiresOn: Date | null = null;
      if (date) {
        if (typeof date !== "string" || !z.iso.date().safeParse(date).success) return { error: "Enter a valid expiry date." };
        expiresOn = new Date(`${date}T00:00:00.000Z`);
        const previous = issue.expiresOn?.toISOString().slice(0, 10);
        if (date !== previous && date < new Date().toISOString().slice(0, 10)) return { error: "Choose today or a future expiry date." };
      }

      const changed = issue.uid !== parsedUid.data;
      action = issue.uid ? "CORRECT_UID" : "ASSIGN_UID";
      data = {
        uid: parsedUid.data,
        expiresOn,
        status: issue.status === "PRINTED" ? "UID_ASSIGNED" : issue.status === "ACTIVATED" && changed ? "AWAITING_PICKUP" : issue.status,
        ...(issue.status === "ACTIVATED" && changed && { activatedAt: null }),
      };
      detail = { previousUid: issue.uid, uid: parsedUid.data, expiresOn: expiresOn?.toISOString() ?? null };
      break;
    }
    case "pickup":
      if (issue.status !== "UID_ASSIGNED" || !issue.uid) return { error: "Assign the UID before marking the card awaiting pickup." };
      action = "MARK_PICKUP";
      data = { status: "AWAITING_PICKUP" };
      break;
    case "revoke": {
      if (issue.status === "PAID" || issue.status === "REVOKED") return { error: "Revocation is available for a printed card with an active issuance record." };
      const reason = z.string().trim().min(1).max(300).safeParse(form.get("reason"));
      if (!reason.success) return { error: "Enter a revocation reason up to 300 characters." };
      action = "REVOKE_CARD";
      data = { status: "REVOKED", revokedAt: new Date(), revocationReason: reason.data };
      detail = { reason: reason.data, uid: issue.uid };
      break;
    }
  }

  try {
    await db().$transaction(async (tx) => {
      const updated = await tx.cardIssue.updateMany({
        where: {
          id, lifecycleRevision: revision, renderVersion, status: issue.status,
          ...(intent === "print" && { printKey: issue.printKey }),
        },
        data: { ...data, lifecycleRevision: { increment: 1 } },
      });
      if (!updated.count) throw new CardChanged();
      await tx.schoolAudit.create({
        data: { schoolId: issue.student.schoolId, actorUserId, action, subjectId: id, detail },
      });
    });
    return { message: "Card updated." };
  } catch (error) {
    if (error instanceof CardChanged) return { error: "This card changed. Reload the page before updating it." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "That UID is already assigned to another card." };
    }
    throw error;
  }
}
