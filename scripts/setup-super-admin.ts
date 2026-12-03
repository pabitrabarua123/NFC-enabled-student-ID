import "dotenv/config";
import { authAdmin, sendAccountInvitation } from "@/lib/account-invites";
import { db } from "@/lib/db";
import { email } from "@/lib/validation";

try {
  const address = email.parse(process.argv[2]).toLowerCase();
  const membership = await db().platformAdmin.upsert({ where: { email: address }, create: { email: address }, update: {} });
  if (membership.authUserId) {
    console.log("This account already has Super Admin access. Sign in at /platform/signin.");
  } else {
    const result = await sendAccountInvitation(authAdmin(), {
      email: address, path: "/platform/accept", existingAccount: false,
      subject: "Campus ID Super Admin invitation", invitation: "You’ve been invited to manage Campus ID as a Super Admin.",
    });
    if (result.error) throw new Error(result.error);
    await db().platformAdmin.update({ where: { id: membership.id }, data: { invitedAt: new Date() } });
    console.log(result.message);
    console.log("Super Admin sign-in is at /platform/signin.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Super Admin setup failed.");
  process.exitCode = 1;
} finally {
  if (process.env.DATABASE_URL) await db().$disconnect();
}
