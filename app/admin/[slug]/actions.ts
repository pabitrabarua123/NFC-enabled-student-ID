"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { auth, currentAccount } from "@/lib/auth";
import { layoutSchema } from "@/lib/card";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { requireSchoolAdmin } from "@/lib/school-admin";
import { designSample, normalizeArtwork } from "@/lib/school-design";
import { claimStaffMembership, inviteStaffAccount, staffHome } from "@/lib/school-staff";
import { correctStudent } from "@/lib/school-student";
import { putAsset, readAsset, removeAssets } from "@/lib/storage";
import { findSchool } from "@/lib/student";
import { email, password, schoolSlug } from "@/lib/validation";

type State = { error?: string; message?: string; preview?: string };

export async function staffAccess(slug: string, mode: "signin" | "reset", _state: State, form: FormData): Promise<State> {
  const school = await findSchool(slug);
  if (!school) notFound();
  const address = email.safeParse(form.get("email"));
  if (!address.success) return { error: "Enter a valid email address." };
  const service = await auth();

  if (mode === "reset") {
    const { error } = await service.resetPasswordForEmail(address.data, { redirectTo: appUrl(`/admin/${slug}/accept`) });
    if (error) return { error: "The reset request could not be sent. Try again shortly." };
    return { message: "If the email has an account, a password reset link will be sent." };
  }

  const secret = password.safeParse(form.get("password"));
  if (!secret.success) return { error: "Enter your staff password." };
  const { data, error } = await service.signInWithPassword({ email: address.data, password: secret.data });
  if (error || !data.user?.email_confirmed_at || !data.user.email) {
    return { error: error?.code === "email_not_confirmed" ? "Open your staff invitation to verify your email." : "The email or password could not be verified." };
  }
  const membership = await claimStaffMembership(school.id, { id: data.user.id, email: data.user.email });
  if (!membership) return { error: "This email has no staff access at this school." };
  redirect(staffHome(slug, membership.role));
}

export async function finishStaffAccount(slug: string, _state: State, form: FormData): Promise<State> {
  const school = await findSchool(slug);
  const account = await currentAccount();
  if (!school || !account) return { error: "Open a valid invitation or password reset link." };
  const membership = await claimStaffMembership(school.id, account);
  if (!membership) return { error: "This account has no staff access at this school." };

  const secret = password.safeParse(form.get("password"));
  if (!secret.success) return { error: "Use a password between 8 and 72 characters." };
  const { error } = await (await auth()).updateUser({ password: secret.data });
  if (error) return { error: "The password could not be saved. Choose another password or request a new link." };
  redirect(staffHome(slug, membership.role));
}

export async function signOutStaff(slug: string) {
  await (await auth()).signOut({ scope: "local" });
  redirect(schoolSlug.safeParse(slug).success ? `/admin/${slug}/signin` : "/");
}

export async function sendStaffInvitation(slug: string, _state: State, form: FormData): Promise<State> {
  const { account, school } = await requireSchoolAdmin(slug);
  const address = email.safeParse(form.get("email"));
  const role = z.enum(["DEPARTMENT_ADMIN", "SECURITY_GUARD"]).safeParse(form.get("role"));
  if (!address.success || !role.success) return { error: "Enter a valid email address and choose a staff role." };
  const department = role.data === "DEPARTMENT_ADMIN" ? school.departments.find(({ id }) => id === form.get("departmentId")) : undefined;
  if (role.data === "DEPARTMENT_ADMIN" && !department) return { error: "Choose a department at this school." };

  try {
    const result = await inviteStaffAccount({ school, email: address.data, role: role.data, departmentId: department?.id, actorUserId: account.id });
    revalidatePath(`/admin/${slug}/staff`);
    return result;
  } catch {
    console.error("School Admin staff invitation failed");
    return { error: "The invitation could not be completed. Try again shortly." };
  }
}

export async function saveStudentCorrection(slug: string, id: string, _state: State, form: FormData): Promise<State> {
  const { school, account } = await requireSchoolAdmin(slug);
  const result = await correctStudent({ school, actorUserId: account.id, studentId: id, form });
  if (result.error) return result;

  revalidatePath(`/admin/${slug}`);
  redirect(`/admin/${slug}/students/${id}?saved=1`);
}

export async function saveCardDesign(slug: string, _state: State, form: FormData): Promise<State> {
  const { school, account } = await requireSchoolAdmin(slug);
  const current = school.templates[0];
  if (form.get("base") !== (current?.id ?? "")) return { error: "The published design changed. Reload the page before editing." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("layout")));
  } catch {
    return { error: "The card layout could not be read." };
  }
  const layout = layoutSchema.safeParse(raw);
  if (!layout.success) return { error: "Every field must fit inside the card boundary." };

  const file = form.get("artwork");
  const hasUpload = file instanceof File && file.size > 0;
  let artwork: Buffer | undefined;
  try {
    artwork = hasUpload ? await normalizeArtwork(file) : current?.artworkKey ? await readAsset(current.artworkKey) : undefined;
  } catch {
    return { error: "Choose a valid JPEG or PNG design up to 4 MB, or try reloading the existing artwork." };
  }

  if (form.get("intent") !== "publish") {
    try {
      return { preview: (await designSample(school.name, layout.data, artwork)).toString("base64") };
    } catch {
      return { error: "The image could not be rendered. Check the file and layout." };
    }
  }

  const uploadKey = hasUpload ? `schools/${school.id}/designs/${randomUUID()}.png` : undefined;
  if (uploadKey && artwork) {
    try {
      await putAsset(uploadKey, artwork, "image/png");
    } catch {
      return { error: "The school artwork could not be stored. Try again." };
    }
  }

  try {
    await db().$transaction(async (tx) => {
      const latest = await tx.cardTemplate.findFirst({ where: { schoolId: school.id }, orderBy: { version: "desc" } });
      if (latest?.id !== current?.id) throw new Error("TEMPLATE_CHANGED");
      const published = await tx.cardTemplate.create({
        data: {
          schoolId: school.id, version: (latest?.version ?? 0) + 1, layout: layout.data,
          artworkKey: uploadKey ?? current?.artworkKey, publishedAt: new Date(),
        },
      });
      await tx.schoolAudit.create({
        data: { schoolId: school.id, actorUserId: account.id, action: "PUBLISH_TEMPLATE", subjectId: published.id },
      });
    });
  } catch (error) {
    const conflict = (error instanceof Error && error.message === "TEMPLATE_CHANGED") ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002");
    if (conflict && uploadKey) await removeAssets([uploadKey]);
    return { error: conflict ? "Another admin published a design. Reload to see the current version." : "The design could not be published. Reload before trying again." };
  }

  revalidatePath(`/s/${slug}/review`);
  redirect(`/admin/${slug}/design?published=1`);
}
