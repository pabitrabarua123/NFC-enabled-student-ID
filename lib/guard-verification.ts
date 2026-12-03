import type { Prisma } from "@/generated/prisma/client";
import type { CardStatus, VerificationMethod, VerificationOutcome } from "@/generated/prisma/enums";
import { currentAccount } from "@/lib/auth";
import { snapshotSchema } from "@/lib/card";
import { cardExpired } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { normalizeNfcSerial } from "@/lib/nfc-serial";
import { claimStaffMembership } from "@/lib/school-staff";
import { cardUid, schoolSlug } from "@/lib/validation";

type GuardScope = { schoolId: string; accountId: string; email: string };

export async function guardAccess(slug: string) {
  if (!appConfigured() || !schoolSlug.safeParse(slug).success) return null;
  const [account, school] = await Promise.all([
    currentAccount(),
    db().school.findFirst({ where: { slug, active: true }, select: { id: true, name: true } }),
  ]);
  if (!school) return null;
  const membership = account && await claimStaffMembership(school.id, account, "SECURITY_GUARD");
  const scope = account && membership ? { schoolId: school.id, accountId: account.id, email: account.email } : null;
  return { account, school, scope };
}

function guardSchool(scope: GuardScope): Prisma.SchoolWhereInput {
  return {
    id: scope.schoolId, active: true, staff: { some: { role: "SECURITY_GUARD", authUserId: scope.accountId } },
  };
}

export function verificationOutcome(issue: { status: CardStatus; expiresOn: Date | null } | null, now: Date): VerificationOutcome {
  if (!issue) return "INVALID_UID";
  if (issue.status === "REVOKED") return "REVOKED";
  if (cardExpired(issue.expiresOn, now)) return "EXPIRED";
  return issue.status === "ACTIVATED" ? "ACTIVE" : "AWAITING_PICKUP";
}

export async function verifyCardForGuard(scope: GuardScope, method: VerificationMethod, input: unknown) {
  const manual = cardUid.safeParse(typeof input === "string" ? input.trim() : input);
  const identifier = method === "MANUAL" ? manual.data ?? null : normalizeNfcSerial(input);

  return db().$transaction(async (tx) => {
    const school = await tx.school.findFirst({ where: guardSchool(scope), select: { id: true } });
    if (!school) return null;
    const issue = identifier ? await tx.cardIssue.findFirst({
      where: {
        ...(method === "MANUAL" ? { uid: identifier } : { nfcSerial: identifier, uid: { not: null } }),
        student: { schoolId: school.id },
      },
      select: { id: true, uid: true, status: true, expiresOn: true, snapshot: true },
    }) : null;
    const snapshot = issue && snapshotSchema.safeParse(issue.snapshot);
    const card = snapshot?.success ? snapshot.data : null;
    const checkedAt = new Date();
    const outcome = verificationOutcome(card ? issue : null, checkedAt);
    const check = await tx.cardVerification.create({
      data: {
        schoolId: school.id, guardUserId: scope.accountId, guardEmail: scope.email, method, outcome,
        cardIssueId: issue?.id, uid: issue?.uid, checkedAt,
      },
      select: { id: true },
    });
    return {
      id: check.id, outcome, uid: issue?.uid ?? null,
      student: card ? { name: card.fullName, registration: card.registrationNumber, department: card.department } : null,
    };
  });
}

export async function guardPortraitKey(scope: GuardScope, checkId: string) {
  const check = await db().cardVerification.findFirst({
    where: {
      id: checkId, schoolId: scope.schoolId, guardUserId: scope.accountId, school: guardSchool(scope),
      checkedAt: { gte: new Date(Date.now() - 5 * 60_000) },
      cardIssue: { student: { schoolId: scope.schoolId } },
    },
    select: { cardIssue: { select: { snapshot: true } } },
  });
  if (!check?.cardIssue) return null;
  const card = snapshotSchema.safeParse(check.cardIssue.snapshot);
  return card.success ? card.data.photoKey : null;
}
