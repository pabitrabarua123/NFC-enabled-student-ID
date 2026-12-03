import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { db } from "@/lib/db";
import { claimStaffMembership, inviteStaffAccount } from "@/lib/school-staff";
import { demoKeys, startDemoServices } from "../scripts/demo/providers.mjs";

test("school invitations let existing accounts set a password and recover a deleted Auth binding", {
  skip: !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL for the PostgreSQL integration test",
}, async (t) => {
  const appUrl = "http://127.0.0.1:3001";
  const services = await startDemoServices(appUrl);
  Object.assign(process.env, {
    APP_URL: appUrl, DATABASE_URL: process.env.TEST_DATABASE_URL,
    SUPABASE_URL: services.serviceUrl, SUPABASE_SECRET_KEY: demoKeys.storage,
    SMTP_HOST: "127.0.0.1", SMTP_PORT: String(services.smtpPort), SMTP_FROM: "demo@localhost",
    SMTP_SECURE: "false", SMTP_USER: "", SMTP_PASSWORD: "",
  });

  const prisma = db();
  const schoolId = randomUUID();
  t.after(async () => {
    try {
      await prisma.staffMembership.deleteMany({ where: { schoolId } });
      await prisma.school.deleteMany({ where: { id: schoolId } });
    } finally {
      services.close();
      await prisma.$disconnect();
    }
  });
  const suffix = randomUUID().slice(0, 8);
  const school = await prisma.school.create({
    data: { id: schoolId, slug: `staff-${suffix}`, name: "Staff Test Academy", feeAmount: 500, feeCurrency: "usd" },
  });

  const email = `existing-${suffix}@example.com`;
  const credentials = { email, password: "Test-pw-2049" };
  const auth = createClient(services.serviceUrl, demoKeys.publishable, { auth: { persistSession: false, autoRefreshToken: false } }).auth;
  const signup = await auth.signUp({ ...credentials, options: { emailRedirectTo: `${appUrl}/s/${school.slug}/register` } });
  assert.equal(signup.error, null);
  const inbox = () => fetch(`${services.serviceUrl}/inbox`).then((response) => response.text());
  const href = /href="([^"]*token_hash=[^"]+)"/.exec(await inbox())?.[1];
  assert.ok(href);
  const token = new URL(href.replaceAll("&amp;", "&")).searchParams.get("token_hash");
  assert.ok(token);
  const verified = await auth.verifyOtp({ type: "email", token_hash: token });
  assert.ok(verified.data.user?.email_confirmed_at);

  const invitation = { school, email, role: "SCHOOL_ADMIN" } as const;
  assert.match((await inviteStaffAccount(invitation)).message ?? "", /open the link and set a password/);
  const delivered = (await inbox()).split("</article>")[0];
  assert.match(delivered, /Staff invitation for Staff Test Academy/);
  const setupHref = /href="([^"]*token_hash=[^"]+)"/.exec(delivered)?.[1];
  assert.ok(setupHref);
  const setupLink = new URL(setupHref.replaceAll("&amp;", "&"));
  assert.equal(setupLink.pathname, "/auth/confirm");
  assert.equal(setupLink.searchParams.get("redirect_to"), `${appUrl}/admin/${school.slug}/accept`);
  assert.equal(setupLink.searchParams.get("type"), "recovery");
  const setupToken = setupLink.searchParams.get("token_hash");
  assert.ok(setupToken);
  assert.ok((await prisma.staffMembership.findUniqueOrThrow({
    where: { schoolId_email: { schoolId: school.id, email } },
  })).invitedAt);
  assert.equal((await auth.signInWithPassword(credentials)).data.user?.id, verified.data.user.id);
  const setup = await auth.verifyOtp({ type: "recovery", token_hash: setupToken });
  assert.equal(setup.data.user?.id, verified.data.user.id);
  const newPassword = "Updated-test-pw-9053";
  assert.equal((await auth.updateUser({ password: newPassword })).error, null);
  assert.equal((await auth.signInWithPassword(credentials)).data.user, null);
  assert.equal((await auth.signInWithPassword({ email, password: newPassword })).data.user?.id, verified.data.user.id);
  assert.ok(await claimStaffMembership(school.id, { id: verified.data.user.id, email }, "SCHOOL_ADMIN"));

  process.env.SUPABASE_SECRET_KEY = "fixture-invalid-secret";
  const failure = await inviteStaffAccount(invitation);
  assert.match(failure.error ?? "", /could not be checked/);
  assert.equal((await prisma.staffMembership.findUniqueOrThrow({
    where: { schoolId_email: { schoolId: school.id, email } },
  })).authUserId, verified.data.user.id);
  process.env.SUPABASE_SECRET_KEY = demoKeys.storage;

  assert.match((await inviteStaffAccount(invitation)).message ?? "", /open the link and set a password/);
  assert.equal((await inbox()).match(/Staff invitation for Staff Test Academy/g)?.length, 2);

  const formerEmail = `deleted-${suffix}@example.com`;
  const stale = await prisma.staffMembership.create({
    data: { schoolId: school.id, email: formerEmail, role: "SCHOOL_ADMIN", authUserId: randomUUID(), acceptedAt: new Date() },
  });
  assert.match((await inviteStaffAccount({ ...invitation, email: formerEmail })).message ?? "", /Invitation sent/);
  const renewed = await prisma.staffMembership.findUniqueOrThrow({ where: { id: stale.id } });
  assert.equal(renewed.authUserId, null);
  assert.equal(renewed.acceptedAt, null);
  assert.ok(renewed.invitedAt);
});

