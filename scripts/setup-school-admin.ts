import "dotenv/config";
import { db } from "@/lib/db";
import { inviteStaffAccount } from "@/lib/school-staff";
import { email, schoolSlug } from "@/lib/validation";

try {
  const slug = schoolSlug.parse(process.argv[2]);
  const address = email.parse(process.argv[3]);
  const school = await db().school.findFirst({ where: { slug, active: true } });
  if (!school) throw new Error("School not found. Seed the demo school or use an existing school slug.");
  const result = await inviteStaffAccount({ school, email: address, role: "SCHOOL_ADMIN" });
  if (result.error) throw new Error(result.error);
  console.log(result.message);
  console.log(`Staff sign-in is at /admin/${slug}/signin.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "School Admin setup failed.");
  process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await db().$disconnect();
}
