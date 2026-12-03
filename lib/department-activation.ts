import type { Prisma } from "@/generated/prisma/client";
import { currentAccount } from "@/lib/auth";
import { snapshotSchema } from "@/lib/card";
import { cardExpired, utcToday } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { claimStaffMembership } from "@/lib/school-staff";
import { cardUid, schoolSlug } from "@/lib/validation";

type DepartmentScope = {
  schoolId: string;
  departmentId: string;
  accountId: string;
};

export async function departmentAccess(slug: string) {
  if (!appConfigured() || !schoolSlug.safeParse(slug).success) return null;
  const [account, school] = await Promise.all([
    currentAccount(),
    db().school.findFirst({ where: { slug, active: true }, select: { id: true, name: true } }),
  ]);
  if (!school) return null;
  const membership = account && await claimStaffMembership(school.id, account, "DEPARTMENT_ADMIN");
  const department = membership?.department;
  const scope = account && department
    ? { schoolId: school.id, departmentId: department.id, accountId: account.id }
    : null;
  return { account, school, department, scope };
}

function departmentStudent(scope: DepartmentScope): Prisma.StudentWhereInput {
  return {
    schoolId: scope.schoolId,
    departmentId: scope.departmentId,
    school: {
      active: true,
      staff: { some: { role: "DEPARTMENT_ADMIN", departmentId: scope.departmentId, authUserId: scope.accountId } },
    },
  };
}

export async function findDepartmentCard(scope: DepartmentScope, key: { uid: string } | { id: string }) {
  const issue = await db().cardIssue.findFirst({
    where: { ...key, uid: "uid" in key ? key.uid : { not: null }, student: departmentStudent(scope) },
    select: {
      id: true, uid: true, status: true, lifecycleRevision: true, activatedAt: true, expiresOn: true, snapshot: true,
      student: { select: { issues: { select: { id: true }, orderBy: { issueNumber: "desc" }, take: 1 } } },
    },
  });
  if (!issue || issue.student.issues[0]?.id !== issue.id) return null;
  const snapshot = snapshotSchema.safeParse(issue.snapshot);
  return snapshot.success ? { ...issue, snapshot: snapshot.data } : null;
}

export async function activateDepartmentCard(scope: DepartmentScope, uid: string, id: string, revision: number) {
  if (!cardUid.safeParse(uid).success) return { error: "Enter the factory UID as exactly 10 digits." };

  const issue = await findDepartmentCard(scope, { uid });
  if (!issue || issue.id !== id) return { error: "No matching card was found in your department." };
  if (issue.status === "ACTIVATED") return { error: "This card is already activated." };
  if (issue.status !== "AWAITING_PICKUP" || cardExpired(issue.expiresOn)) {
    return { error: "Activation requires an unexpired card awaiting pickup." };
  }
  if (issue.lifecycleRevision !== revision) return { error: "The card changed. Look it up again before activating it." };

  const activatedAt = new Date();
  const saved = await db().$transaction(async (tx) => {
    const result = await tx.cardIssue.updateMany({
      where: {
        id, uid, status: "AWAITING_PICKUP", lifecycleRevision: revision,
        OR: [{ expiresOn: null }, { expiresOn: { gte: utcToday(activatedAt) } }],
        student: departmentStudent(scope),
      },
      data: { status: "ACTIVATED", activatedAt, lifecycleRevision: { increment: 1 } },
    });
    if (!result.count) return false;
    await tx.schoolAudit.create({
      data: { schoolId: scope.schoolId, actorUserId: scope.accountId, action: "ACTIVATE_CARD", subjectId: id, detail: { uid } },
    });
    return true;
  });
  return saved ? { message: "Card activated." } : { error: "The card changed. Look it up again to see its current status." };
}
