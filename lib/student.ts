import { notFound, redirect } from "next/navigation";
import { currentStudent } from "@/lib/auth";
import { db } from "@/lib/db";
import { schoolSlug } from "@/lib/validation";

export async function findSchool(slug: string) {
  if (!schoolSlug.safeParse(slug).success) return null;
  return db().school.findFirst({
    where: { slug, active: true },
    include: {
      departments: { orderBy: { name: "asc" } },
      templates: { where: { publishedAt: { not: null } }, orderBy: { version: "desc" }, take: 1 },
    },
  });
}

export async function authorizedSchool(slug: string) {
  const user = await currentStudent();
  if (!user) redirect(`/s/${slug}/signin`);
  const school = await findSchool(slug);
  if (!school) notFound();
  return { user, school };
}

export function findStudent(schoolId: string, userId: string) {
  return db().student.findUnique({
    where: { schoolId_userId: { schoolId, userId } },
    include: {
      department: true,
      template: true,
      payment: true,
      issues: {
        orderBy: { issueNumber: "desc" },
        take: 1,
        include: { jobs: { where: { kind: "RENDER_CARD" }, select: { status: true } } },
      },
    },
  });
}
