import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { normalizeUpload, snapshotSchema } from "@/lib/card";
import { db } from "@/lib/db";
import { findAdminStudent } from "@/lib/school-admin";
import { putAsset, removeAssets } from "@/lib/storage";
import { registrationDetails } from "@/lib/validation";

class StudentChanged extends Error {}

export async function correctStudent(input: {
  school: { id: string; name: string; departments: { id: string; name: string }[] };
  actorUserId: string;
  studentId: string;
  form: FormData;
}) {
  const { school, actorUserId, studentId, form } = input;
  const parsed = registrationDetails.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { revision, ...details } = parsed.data;
  const department = school.departments.find(({ id }) => id === details.departmentId);
  if (!department) return { error: "Choose a department at this school." };

  const student = await findAdminStudent(school.id, studentId);
  if (!student || student.revision !== revision) return { error: "The student record changed. Reload it before saving." };
  const issue = student.issues[0];
  if (issue && issue.status !== "PAID") return { error: "This card has advanced past printing. Its details require a reissue to change." };
  if (student.status === "PAID" && (!issue || !student.payment?.paidAt)) {
    return { error: "This paid record has an incomplete card issue. Contact platform support." };
  }

  const uploads: { field: "photoKey" | "signatureKey"; key: string; png: Buffer; type: string }[] = [];
  for (const kind of ["photo", "signature"] as const) {
    const file = form.get(kind);
    if (!(file instanceof File) || !file.size) continue;

    const photo = kind === "photo";
    try {
      uploads.push({
        field: photo ? "photoKey" : "signatureKey",
        png: await normalizeUpload(file, kind),
        key: `schools/${school.id}/students/${student.userId}/${kind}-${randomUUID()}.${photo ? "jpg" : "png"}`,
        type: photo ? "image/jpeg" : "image/png",
      });
    } catch {
      return { error: photo ? "Choose a valid JPEG or PNG portrait of at least 200 × 230 pixels, up to 2.5 MB." : "Choose a JPEG or PNG signature up to 2.5 MB." };
    }
  }

  const keys: { photoKey?: string; signatureKey?: string } = Object.fromEntries(uploads.map(({ field, key }) => [field, key]));
  const files = uploads.map(({ key }) => key);
  const results = await Promise.allSettled(uploads.map(({ key, png, type }) => putAsset(key, png, type)));
  if (results.some((result) => result.status === "rejected")) {
    await removeAssets(files);
    return { error: "The images could not be stored. Try again." };
  }

  try {
    const payment = student.payment;
    await db().$transaction(async (tx) => {
      const updated = await tx.student.updateMany({
        where: { id: student.id, schoolId: school.id, revision, status: student.status },
        data: { ...details, ...keys, revision: { increment: 1 } },
      });
      if (!updated.count) throw new StudentChanged();

      if (issue && payment) {
        const snapshot = snapshotSchema.parse({
          fullName: details.fullName,
          registrationNumber: details.registrationNumber,
          department: department.name,
          school: school.name,
          photoKey: keys.photoKey ?? student.photoKey,
          signatureKey: keys.signatureKey ?? student.signatureKey,
        });

        await tx.job.upsert({
          where: { cardIssueId_kind: { cardIssueId: issue.id, kind: "RENDER_CARD" } },
          create: { cardIssueId: issue.id, paymentId: payment.id, kind: "RENDER_CARD" },
          update: { status: "PENDING", attempts: 0, availableAt: new Date(), leaseToken: null, leaseUntil: null, lastError: null },
        });
        const requeued = await tx.cardIssue.updateMany({
          where: { id: issue.id, status: "PAID", renderVersion: issue.renderVersion },
          data: { snapshot, printKey: null, renderVersion: { increment: 1 } },
        });
        if (!requeued.count) throw new StudentChanged();
      }
      await tx.schoolAudit.create({ data: { schoolId: school.id, actorUserId, action: "EDIT_STUDENT", subjectId: student.id } });
    });
  } catch (error) {
    if (error instanceof StudentChanged) {
      await removeAssets(files);
      return { error: "The student or card changed during this edit. Reload the record and try again." };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await removeAssets(files);
      return { error: "This registration number is already in use at the school." };
    }
    console.error("School Admin student correction failed");
    return { error: "The change could not be saved. Reload the record before trying again." };
  }

  if (issue?.printKey) await removeAssets([issue.printKey]);
  return { message: issue ? "Student saved. The new card is queued for rendering." : "Student saved." };
}
