"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { auth, currentAccount } from "@/lib/auth";
import { parseCardFee } from "@/lib/card-fee";
import { updateCardIssuance } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { prepareInquiryInvitation } from "@/lib/inquiry-onboarding";
import { claimPlatformAdmin, requirePlatformAdmin } from "@/lib/platform-admin";
import { reviewCardReplacement } from "@/lib/replacements";
import { inviteStaffAccount } from "@/lib/school-staff";
import { email, password, schoolSlug } from "@/lib/validation";

type State = { message?: string; error?: string };

export async function platformSignIn(mode: "signin" | "reset" | "accept", _state: State, form: FormData): Promise<State> {
  const client = await auth();
  if (mode === "accept") {
    const account = await currentAccount();
    if (!account || !(await claimPlatformAdmin(account))) return { error: "Open a valid Super Admin invitation or reset link." };
    const entered = password.safeParse(form.get("password"));
    if (!entered.success) return { error: "Use a password between 8 and 72 characters." };
    const { error } = await client.updateUser({ password: entered.data });
    if (error) return { error: "The password could not be saved. Choose another password or request a new link." };
    redirect("/platform");
  }

  const address = email.safeParse(form.get("email"));
  if (!address.success) return { error: "Enter a valid email address." };
  if (mode === "reset") {
    const { error } = await client.resetPasswordForEmail(address.data, { redirectTo: appUrl("/platform/accept") });
    return error
      ? { error: "The reset request could not be sent. Try again shortly." }
      : { message: "If the email has an account, a password reset link will be sent." };
  }

  const entered = password.safeParse(form.get("password"));
  if (!entered.success) return { error: "Enter your Super Admin password." };
  const { data, error } = await client.signInWithPassword({ email: address.data, password: entered.data });
  if (error || !data.user?.email_confirmed_at || !data.user.email) {
    return { error: "The email or password could not be verified." };
  }
  if (!(await claimPlatformAdmin({ id: data.user.id, email: data.user.email }))) {
    return { error: "Super Admin access is required for this portal." };
  }
  redirect("/platform");
}

export async function signOutPlatform() {
  await (await auth()).signOut({ scope: "local" });
  redirect("/platform/signin");
}

const schoolFields = z.object({
  name: z.string().trim().min(2, "Enter a school name.").max(100),
  currency: z.string().trim().toLowerCase().regex(/^[a-z]{3}$/, "Enter a three-letter currency code."),
  fee: z.string().trim(),
});

export async function savePlatformSchool(slug: string, _state: State, form: FormData): Promise<State> {
  const { account } = await requirePlatformAdmin();
  const fields = schoolFields.safeParse(Object.fromEntries(form));
  const identifier = schoolSlug.safeParse(slug || form.get("slug"));
  if (!fields.success) return { error: fields.error.issues[0].message };
  if (!identifier.success) return { error: "Enter a unique slug using lowercase letters, digits, and hyphens." };
  const { name, currency, fee } = fields.data;
  const price = parseCardFee(fee, currency);
  if (!price.amount) return { error: price.error };
  const active = form.get("active") === "on";

  try {
    const updated = await db().$transaction(async (tx) => {
      const data = { name, feeAmount: price.amount, feeCurrency: currency, active };
      const school = slug
        ? await tx.school.update({ where: { slug }, data })
        : await tx.school.create({ data: { ...data, slug: identifier.data } });
      await tx.schoolAudit.create({
        data: { schoolId: school.id, actorUserId: account.id, subjectId: school.id, action: slug ? "EDIT_SCHOOL" : "CREATE_SCHOOL" },
      });
      return school;
    });
    revalidatePath("/platform/schools");
    revalidatePath(`/platform/schools/${updated.slug}`);
    revalidatePath(`/s/${updated.slug}`, "layout");
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "That school slug is already in use." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") notFound();
    throw error;
  }
  redirect(`/platform/schools/${identifier.data}?saved=1`);
}

export async function saveDepartment(slug: string, id: string, _state: State, form: FormData): Promise<State> {
  const { account } = await requirePlatformAdmin();
  const name = z.string().trim().min(2).max(100).safeParse(form.get("name"));
  if (!name.success) return { error: "Enter a department name between 2 and 100 characters." };
  if (id && !z.uuid().safeParse(id).success) notFound();
  const school = await db().school.findUnique({ where: { slug }, select: { id: true } });
  if (!school) notFound();
  try {
    const saved = await db().$transaction(async (tx) => {
      if (id) {
        const updated = await tx.department.updateMany({ where: { id, schoolId: school.id }, data: { name: name.data } });
        if (!updated.count) return false;
      }
      const department = id ? { id } : await tx.department.create({ data: { name: name.data, schoolId: school.id } });
      await tx.schoolAudit.create({
        data: { schoolId: school.id, actorUserId: account.id, subjectId: department.id, action: "EDIT_DEPARTMENT", detail: { name: name.data } },
      });
      return true;
    });
    if (!saved) return { error: "This department is unavailable in the selected school." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "A department with that name already exists at this school." };
    throw error;
  }
  revalidatePath(`/platform/schools/${slug}`);
  return { message: "Department saved." };
}

export async function inviteSchoolAdmin(slug: string, _state: State, form: FormData): Promise<State> {
  const { account } = await requirePlatformAdmin();
  const address = email.safeParse(form.get("email"));
  if (!address.success) return { error: "Enter a valid email address." };
  return sendSchoolAdminInvite(slug, address.data, account.id);
}

export async function inviteInquiryContact(id: string): Promise<State> {
  const { account } = await requirePlatformAdmin();
  if (!z.uuid().safeParse(id).success) notFound();

  let prepared;
  try {
    prepared = await prepareInquiryInvitation(id, account.id);
  } catch (error) {
    console.error("School inquiry setup failed", error instanceof Error ? error.name : "Error");
    return { error: "School setup couldn’t be completed. Please try again." };
  }
  if (!prepared) notFound();
  if (!prepared.invitation) return prepared;

  const { schoolSlug: slug, email: address, leaseUntil } = prepared.invitation;
  try {
    return await sendSchoolAdminInvite(slug, address, account.id);
  } catch (error) {
    console.error("School inquiry invitation failed", error instanceof Error ? error.name : "Error");
    return { error: "The school is ready. Try sending the invitation again." };
  } finally {
    await db().schoolInquiry.updateMany({
      where: { id, invitationLeaseUntil: leaseUntil }, data: { invitationLeaseUntil: null },
    }).catch(() => console.error("Could not clear the school invitation claim"));
    revalidatePath(`/platform/inquiries/${id}`);
    revalidatePath("/platform/schools");
  }
}

async function sendSchoolAdminInvite(slug: string, address: string, actorUserId: string): Promise<State> {
  const school = await db().school.findUnique({ where: { slug } });
  if (!school) notFound();
  if (!school.active) return { error: "Enable the school before inviting a School Admin." };
  try {
    const result = await inviteStaffAccount({ school, email: address, role: "SCHOOL_ADMIN", actorUserId });
    revalidatePath(`/platform/schools/${slug}`);
    return result;
  } catch {
    return { error: "The invitation could not be completed. Try again shortly." };
  }
}

export async function reviewReplacement(id: string, _state: State, form: FormData): Promise<State> {
  const { account } = await requirePlatformAdmin();
  const result = await reviewCardReplacement(id, account.id, form);
  if (result.error !== undefined) return result;
  revalidatePath("/platform/replacements");
  revalidatePath(`/platform/replacements/${id}`);
  revalidatePath("/platform/cards");
  revalidatePath(`/s/${result.slug}/status`);
  revalidatePath(`/s/${result.slug}/replacement`);
  redirect(`/platform/replacements/${id}`);
}

export async function changeCard(id: string, _state: State, form: FormData): Promise<State> {
  const { account } = await requirePlatformAdmin();
  const result = await updateCardIssuance(id, account.id, form);
  if (result.error) return result;
  revalidatePath("/platform/cards");
  revalidatePath(`/platform/cards/${id}`);
  redirect(`/platform/cards/${id}?saved=1`);
}
