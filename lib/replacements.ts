import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { CardStatus, ReplacementStatus } from "@/generated/prisma/enums";
import { snapshotSchema } from "@/lib/card";
import { db } from "@/lib/db";
import { registrationDetails } from "@/lib/validation";

export const replacementLabels: Record<ReplacementStatus, string> = {
  PENDING: "Replacement requested",
  APPROVED: "Approved",
  DECLINED: "Declined",
};

export function canRequestReplacement(issue?: { status: CardStatus }) {
  return Boolean(issue && issue.status !== "PAID");
}

const reasonField = z.string().trim().min(1).max(300);

class ReviewConflict extends Error {}

async function lockReplacementStudent(tx: Prisma.TransactionClient, studentId: string) {
  // Serialize submissions and review for a student before reading their latest issue.
  await tx.$queryRaw`SELECT "id" FROM "student_id"."Student" WHERE "id" = ${studentId}::uuid FOR NO KEY UPDATE`;
}

export async function requestCardReplacement(schoolId: string, userId: string, issueId: string, form: FormData) {
  const reason = reasonField.safeParse(form.get("reason"));
  if (!reason.success) return { error: "Enter a replacement reason up to 300 characters." };

  try {
    return await db().$transaction(async (tx) => {
      const owner = await tx.student.findUnique({
        where: { schoolId_userId: { schoolId, userId } },
        select: { id: true },
      });
      if (!owner) return { error: "A replacement can be requested for your current printed card." };
      await lockReplacementStudent(tx, owner.id);
      const student = await tx.student.findUnique({
        where: { id: owner.id, userId, schoolId, school: { active: true } },
        select: {
          id: true, status: true, payment: { select: { paidAt: true } },
          issues: { select: { id: true, status: true }, orderBy: { issueNumber: "desc" }, take: 1 },
        },
      });
      const issue = student?.issues[0];
      if (!student || student.status !== "PAID" || !student.payment?.paidAt || !issue || issue.id !== issueId || !canRequestReplacement(issue)) {
        return { error: "A replacement can be requested for your current printed card." };
      }
      const request = await tx.replacementRequest.create({
        data: { studentId: student.id, originalIssueId: issue.id, reason: reason.data },
      });
      await tx.schoolAudit.create({
        data: { schoolId, actorUserId: userId, action: "REQUEST_REPLACEMENT", subjectId: request.id, detail: { originalIssueId: issue.id } },
      });
      return { message: "Replacement requested." };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "You already have a replacement request awaiting review." };
    }
    throw error;
  }
}

export async function reviewCardReplacement(id: string, actorUserId: string, form: FormData) {
  const decision = z.enum(["APPROVED", "DECLINED"]).safeParse(form.get("decision"));
  if (!z.uuid().safeParse(id).success || !decision.success) return { error: "Open a pending request and choose a decision." };
  const note = z.string().trim().max(300).safeParse(form.get("note") ?? "");
  if (!note.success || (decision.data === "DECLINED" && !note.data)) return { error: "Enter a decision note up to 300 characters. Declines require a reason." };

  const fields = decision.data === "APPROVED" ? registrationDetails.safeParse(Object.fromEntries(form)) : null;
  if (fields && !fields.success) return { error: fields.error.issues[0].message };

  try {
    return await db().$transaction(async (tx) => {
      const target = await tx.replacementRequest.findUnique({ where: { id }, select: { studentId: true } });
      if (!target) return { error: "The replacement request could not be found." };
      await lockReplacementStudent(tx, target.studentId);
      const reviewedAt = new Date();
      const claimed = await tx.replacementRequest.updateMany({
        where: { id, status: "PENDING" },
        data: { status: decision.data, reviewedBy: actorUserId, reviewedAt, decisionNote: note.data || null },
      });
      if (!claimed.count) return { error: "This request has already been reviewed. Reload to see the decision." };

      const request = await tx.replacementRequest.findUniqueOrThrow({
        where: { id },
        include: {
          originalIssue: true,
          student: {
            include: {
              school: true, payment: true,
              issues: { orderBy: { issueNumber: "desc" }, take: 1, select: { id: true } },
            },
          },
        },
      });
      const { student, originalIssue } = request;
      const audit = { schoolId: student.schoolId, actorUserId, subjectId: id };

      if (!fields) {
        await tx.schoolAudit.create({
          data: { ...audit, action: "DECLINE_REPLACEMENT", detail: { originalIssueId: originalIssue.id, note: note.data } },
        });
        return { message: "Replacement declined.", slug: student.school.slug };
      }

      if (!student.school.active) throw new ReviewConflict("Enable the school before approving its replacement requests.");
      if (student.status !== "PAID" || !student.payment?.paidAt || student.issues[0]?.id !== originalIssue.id || !canRequestReplacement(originalIssue)) {
        throw new ReviewConflict("This request no longer matches the student's current printed card.");
      }

      const { revision, ...details } = fields.data;
      const department = await tx.department.findUnique({
        where: { schoolId_id: { schoolId: student.schoolId, id: details.departmentId } },
      });
      if (!department) throw new ReviewConflict("Choose a department at this school.");
      const template = await tx.cardTemplate.findFirst({
        where: { schoolId: student.schoolId, publishedAt: { not: null } },
        orderBy: { version: "desc" },
        select: { id: true },
      });
      const templateId = template?.id ?? originalIssue.templateId;
      const snapshot = snapshotSchema.safeParse({
        fullName: details.fullName,
        registrationNumber: details.registrationNumber,
        department: department.name,
        school: student.school.name,
        photoKey: student.photoKey,
        signatureKey: student.signatureKey,
      });
      if (!snapshot.success) throw new ReviewConflict("The student's photo or signature is missing. Review the student record before approving.");

      const updated = await tx.student.updateMany({
        where: { id: student.id, revision, status: "PAID" },
        data: { ...details, templateId, revision: { increment: 1 } },
      });
      if (!updated.count) throw new ReviewConflict("The student record changed. Reload before approving.");

      const revoke = originalIssue.status !== "REVOKED";
      const reason = "Replaced after approved request";
      const retired = await tx.cardIssue.updateMany({
        where: { id: originalIssue.id, status: originalIssue.status, lifecycleRevision: originalIssue.lifecycleRevision },
        data: {
          ...(revoke && { status: "REVOKED", revokedAt: reviewedAt, revocationReason: reason }),
          lifecycleRevision: { increment: 1 },
        },
      });
      if (!retired.count) throw new ReviewConflict("The original card changed. Reload before approving.");

      const replacement = await tx.cardIssue.create({
        data: {
          studentId: student.id, templateId, issueNumber: originalIssue.issueNumber + 1, snapshot: snapshot.data,
        },
      });
      await tx.job.create({ data: { paymentId: student.payment.id, cardIssueId: replacement.id, kind: "RENDER_CARD" } });
      await tx.replacementRequest.update({ where: { id }, data: { replacementIssueId: replacement.id } });
      if (revoke) {
        await tx.schoolAudit.create({
          data: { ...audit, subjectId: originalIssue.id, action: "REVOKE_CARD", detail: { uid: originalIssue.uid, reason } },
        });
      }
      await tx.schoolAudit.create({
        data: {
          ...audit, action: "APPROVE_REPLACEMENT",
          detail: { originalIssueId: originalIssue.id, replacementIssueId: replacement.id },
        },
      });
      return { message: "Replacement approved and queued for printing.", slug: student.school.slug };
    });
  } catch (error) {
    if (error instanceof ReviewConflict) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "A registration number or issue number is already in use. Check the details and reload the request." };
    }
    throw error;
  }
}
