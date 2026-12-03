import { notFound, redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";

export async function claimPlatformAdmin(account: { id: string; email: string }) {
  const bound = await db().platformAdmin.findUnique({ where: { authUserId: account.id } });
  if (bound) return bound;

  const email = account.email.trim().toLowerCase();
  await db().platformAdmin.updateMany({
    where: { email, authUserId: null },
    data: { authUserId: account.id, acceptedAt: new Date() },
  });
  return db().platformAdmin.findUnique({ where: { authUserId: account.id } });
}

export async function platformAccess() {
  if (!appConfigured()) return null;
  const account = await currentAccount();
  if (!account) return null;
  const membership = await claimPlatformAdmin(account);
  return membership ? { account, membership } : null;
}

export async function requirePlatformAdmin() {
  const access = await platformAccess();
  if (access) return access;
  if (appConfigured() && !(await currentAccount())) redirect("/platform/signin");
  notFound();
}
