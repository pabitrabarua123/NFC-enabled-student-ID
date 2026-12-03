import "dotenv/config";
import { demoLayout } from "@/lib/card";
import { db } from "@/lib/db";
import { localDemoService } from "@/lib/env";
import { inviteStaffAccount } from "@/lib/school-staff";
import { ensurePrivateBucket } from "@/lib/storage";
import { schoolSlug } from "@/lib/validation";

try {
  const slug = schoolSlug.parse(process.argv[2] ?? "demo-academy");
  const schoolName = process.argv[3] ?? "Demo Academy";
  await ensurePrivateBucket();
  const school = await db().$transaction(async (tx) => {
    const school = await tx.school.upsert({
      where: { slug },
      update: {},
      create: { slug, name: schoolName, feeAmount: 500, feeCurrency: "usd" },
    });
    for (const name of ["Arts & Humanities", "Business", "Engineering", "Science"]) {
      await tx.department.upsert({
        where: { schoolId_name: { schoolId: school.id, name } },
        update: {},
        create: { schoolId: school.id, name },
      });
    }
    await tx.cardTemplate.upsert({
      where: { schoolId_version: { schoolId: school.id, version: 1 } },
      update: {},
      create: { schoolId: school.id, version: 1, layout: demoLayout, publishedAt: new Date() },
    });
    return school;
  });
  if (localDemoService()) {
    const demos = slug === "demo-academy"
      ? [{ department: "Engineering", email: "department-admin@example.com" }, { department: "Science", email: "science-admin@example.com" }]
      : [{ department: "Engineering", email: "west-department@example.com" }];
    const guard = await inviteStaffAccount({
      school, role: "SECURITY_GUARD", email: slug === "demo-academy" ? "guard@example.com" : "west-guard@example.com",
    });
    if (guard.error) throw new Error(guard.error);
    for (const demo of demos) {
      const department = await db().department.findUniqueOrThrow({ where: { schoolId_name: { schoolId: school.id, name: demo.department } } });
      const result = await inviteStaffAccount({ school, role: "DEPARTMENT_ADMIN", email: demo.email, departmentId: department.id });
      if (result.error) throw new Error(result.error);
    }
  }
  console.log(`${schoolName} is ready at /s/${slug}.`);
} catch (error) {
  console.error("Demo setup failed.", error instanceof Error ? error.message : "");
  process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await db().$disconnect();
}
