import { authAdmin, sendAccountInvitation } from "@/lib/account-invites";
import type { StaffRole } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

type Account = { id: string; email: string };

export function staffHome(slug: string, role: StaffRole) {
  if (role === "SCHOOL_ADMIN") return `/admin/${slug}`;
  if (role === "DEPARTMENT_ADMIN") return `/department/${slug}`;
  return `/admin/${slug}/accept?ready=1`;
}

export async function claimStaffMembership(schoolId: string, account: Account, role?: StaffRole) {
  const bound = await db().staffMembership.findUnique({
    where: { schoolId_authUserId: { schoolId, authUserId: account.id } },
    include: { department: true },
  });
  if (bound) return !role || bound.role === role ? bound : null;

  const membership = await db().staffMembership.findFirst({
    where: { schoolId, authUserId: null, email: account.email.trim().toLowerCase(), ...(role && { role }) },
    include: { department: true },
  });
  if (!membership) return null;

  await db().staffMembership.updateMany({
    where: { id: membership.id, authUserId: null },
    data: { authUserId: account.id, acceptedAt: new Date() },
  });
  return db().staffMembership.findFirst({ where: { id: membership.id, authUserId: account.id }, include: { department: true } });
}

export async function inviteStaffAccount(input: {
  school: { id: string; slug: string; name: string };
  email: string;
  role: StaffRole;
  departmentId?: string;
  actorUserId?: string;
}): Promise<{ message?: string; error?: string }> {
  const { school, role, actorUserId } = input;
  const email = input.email.trim().toLowerCase();
  const departmentId = input.departmentId ?? null;

  const membership = await db().$transaction(async (tx) => {
    const inserted = await tx.staffMembership.createMany({
      data: [{ schoolId: school.id, email, role, departmentId }],
      skipDuplicates: true,
    });
    const row = await tx.staffMembership.findUniqueOrThrow({ where: { schoolId_email: { schoolId: school.id, email } } });
    if (inserted.count && actorUserId) {
      await tx.schoolAudit.create({
        data: { schoolId: school.id, actorUserId, action: "INVITE_STAFF", subjectId: row.id },
      });
    }
    return row;
  });

  if (membership.role !== role || membership.departmentId !== departmentId) {
    return { error: "That email already has a different role or department at this school." };
  }

  const service = authAdmin();
  let existingAccount = false;
  if (membership.authUserId) {
    const { data, error } = await service.getUserById(membership.authUserId);
    const deleted = error?.code === "user_not_found" || error?.status === 404 || Boolean(data.user?.deleted_at);
    if (deleted) {
      const reset = await db().staffMembership.updateMany({
        where: { id: membership.id, authUserId: membership.authUserId },
        data: { authUserId: null, acceptedAt: null, invitedAt: null },
      });
      if (!reset.count) return { error: "This staff record changed. Submit the invitation again." };
    } else {
      if (error || !data.user) return { error: "The linked account could not be checked. Try again shortly." };
      if (data.user.email?.toLowerCase() !== email) {
        return { error: "This staff role is linked to an account using a different email address." };
      }
      existingAccount = true;
    }
  }

  const result = await sendAccountInvitation(service, {
    email, path: `/admin/${school.slug}/accept`, existingAccount,
    subject: `Staff invitation for ${school.name}`,
    invitation: `You’ve been invited to join ${school.name} as staff in Campus ID.`,
  });
  if (result.error) return result;
  await db().staffMembership.update({ where: { id: membership.id }, data: { invitedAt: new Date() } });
  return result;
}
