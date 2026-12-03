import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { currentAccount } from "@/lib/auth";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { claimStaffMembership } from "@/lib/school-staff";
import { findSchool } from "@/lib/student";

export const roleLabels = {
  SCHOOL_ADMIN: "School Admin",
  DEPARTMENT_ADMIN: "Department Admin",
  SECURITY_GUARD: "Security Guard",
} as const;

export async function schoolAdminAccess(slug: string) {
  if (!appConfigured()) return null;
  const account = await currentAccount();
  if (!account) return null;
  const school = await findSchool(slug);
  if (!school) return null;
  const membership = await claimStaffMembership(school.id, account, "SCHOOL_ADMIN");
  return membership ? { account, school, membership } : null;
}

export async function requireSchoolAdmin(slug: string) {
  const access = await schoolAdminAccess(slug);
  if (access) return access;
  if (appConfigured() && !(await currentAccount())) redirect(`/admin/${slug}/signin`);
  notFound();
}

export async function findAdminStudent(schoolId: string, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return db().student.findFirst({
    where: { id, schoolId },
    include: {
      department: true,
      payment: { select: { id: true, paidAt: true } },
      issues: { orderBy: { issueNumber: "desc" }, take: 1 },
    },
  });
}
