"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { auth, currentStudent } from "@/lib/auth";
import { normalizeUpload } from "@/lib/card";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { checkoutForStudent, reconcileCheckout } from "@/lib/payments";
import { requestCardReplacement } from "@/lib/replacements";
import { putAsset, removeAssets } from "@/lib/storage";
import { authorizedSchool, findSchool, findStudent } from "@/lib/student";
import { email, password, registrationDetails, schoolSlug } from "@/lib/validation";

type State = { error?: string; message?: string };

export async function requestReplacement(slug: string, issueId: string, _state: State, form: FormData): Promise<State> {
  if (!schoolSlug.safeParse(slug).success) return { error: "This school is unavailable." };
  const { school, user } = await authorizedSchool(slug);
  const result = await requestCardReplacement(school.id, user.id, issueId, form);
  if (result.error) return result;
  revalidatePath(`/s/${slug}/status`);
  revalidatePath("/platform/replacements");
  redirect(`/s/${slug}/replacement`);
}

export async function accessAccount(slug: string, mode: "signin" | "signup" | "forgot", _previous: State, form: FormData): Promise<State> {
  if (!(await findSchool(slug))) return { error: "This school registration link is unavailable." };
  const address = email.safeParse(form.get("email"));
  if (!address.success) return { error: "Enter a valid email address." };

  const service = await auth();
  if (mode === "forgot") {
    const { error } = await service.resetPasswordForEmail(address.data, { redirectTo: appUrl(`/s/${slug}/reset`) });
    if (error?.status === 429) return { error: "Too many attempts. Wait a minute and try again." };
    if (error) return { error: "We couldn’t send a reset link. Try again shortly." };
    return { message: "If an account exists for that email, you’ll receive a password reset link." };
  }

  const secret = password.safeParse(form.get("password"));
  if (!secret.success) return { error: "Use a password between 8 and 72 characters." };

  if (mode === "signup") {
    const { data, error } = await service.signUp({
      email: address.data,
      password: secret.data,
      options: { emailRedirectTo: appUrl(`/s/${slug}/register`) },
    });
    if (error?.status === 429) return { error: "Too many attempts. Wait a minute and try again." };
    if (error) return { error: "We couldn’t create your account. If you already have one, sign in or reset your password." };
    if (data.session) redirect(`/s/${slug}/register`);
    return { message: "Check your inbox for a verification link. If you already have an account, sign in instead." };
  }

  const { error } = await service.signInWithPassword({ email: address.data, password: secret.data });
  if (error?.code === "email_not_confirmed") return { error: "Verify your email using the link in your inbox before signing in." };
  if (error?.status === 429) return { error: "Too many attempts. Wait a minute and try again." };
  if (error) return { error: "The email or password you entered couldn’t be verified." };
  redirect(`/s/${slug}/register`);
}

export async function resetPassword(slug: string, _previous: State, form: FormData): Promise<State> {
  const user = await currentStudent();
  if (!user) return { error: "Your recovery link expired. Request another link." };
  const secret = password.safeParse(form.get("password"));
  if (!secret.success) return { error: "Use a password between 8 and 72 characters." };
  const { error } = await (await auth()).updateUser({ password: secret.data });
  if (error) return { error: "The password couldn’t be updated. Choose a different password or request another link." };
  redirect(`/s/${slug}/register`);
}

export async function signOut(slug: string) {
  await (await auth()).signOut({ scope: "local" });
  redirect(schoolSlug.safeParse(slug).success ? `/s/${slug}` : "/");
}

export async function saveRegistration(slug: string, _previous: State, form: FormData): Promise<State> {
  const { school, user } = await authorizedSchool(slug);
  const result = registrationDetails.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: result.error.issues[0].message };
  const { revision, ...details } = result.data;
  if (!school.departments.some((department) => department.id === details.departmentId)) {
    return { error: "Choose a department at your school." };
  }

  const existing = await findStudent(school.id, user.id);
  if (existing && existing.status !== "REGISTERED") redirect(`/s/${slug}/status`);
  if ((existing?.revision ?? -1) !== revision) return { error: "Your draft changed in another tab. Reload to see the latest version." };

  const media = [
    { kind: "photo" as const, field: "photoKey" as const, file: form.get("photo"), mime: "image/jpeg", extension: "jpg" },
    { kind: "signature" as const, field: "signatureKey" as const, file: form.get("signature"), mime: "image/png", extension: "png" },
  ];

  const prepared: { field: "photoKey" | "signatureKey"; key: string; body: Buffer; mime: string }[] = [];
  for (const item of media) {
    if (!(item.file instanceof File) || item.file.size === 0) continue;
    try {
      const body = await normalizeUpload(item.file, item.kind);
      prepared.push({
        field: item.field,
        key: `schools/${school.id}/students/${user.id}/${item.kind}-${randomUUID()}.${item.extension}`,
        body,
        mime: item.mime,
      });
    } catch {
      return { error: item.kind === "photo" ? "Capture a clear portrait of at least 200 × 230 pixels." : "Upload a valid JPEG or PNG signature up to 2.5 MB." };
    }
  }

  const previousKeys = prepared.flatMap(({ field }) => existing?.[field] ? [existing[field]] : []);
  const mediaKeys = Object.fromEntries(prepared.map(({ field, key }) => [field, key]));
  const uploaded = await Promise.allSettled(prepared.map(({ key, body, mime }) => putAsset(key, body, mime)));
  if (uploaded.some((result) => result.status === "rejected")) {
    await removeAssets(prepared.map(({ key }) => key));
    return { error: "We couldn’t save the images. Try again." };
  }

  try {
    if (existing) {
      const saved = await db().student.updateMany({
        where: { id: existing.id, revision, status: "REGISTERED" },
        data: { ...details, ...mediaKeys, email: user.email, revision: { increment: 1 } },
      });
      if (!saved.count) {
        await removeAssets(prepared.map(({ key }) => key));
        return { error: "Your draft changed in another tab. Reload to see the latest version." };
      }
    } else {
      await db().student.create({ data: { ...details, ...mediaKeys, schoolId: school.id, userId: user.id, email: user.email } });
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await removeAssets(prepared.map(({ key }) => key));
      return { error: "That registration number is already in use, or your draft was created in another tab." };
    }
    console.error("Student draft save failed");
    return { error: "We couldn’t save your draft. Reload to check what was saved before trying again." };
  }

  await removeAssets(previousKeys);
  const ready = media.every(({ field }) => Boolean(mediaKeys[field] ?? existing?.[field]));
  redirect(`/s/${slug}/${ready && form.get("intent") === "review" ? "review" : "register?saved=1"}`);
}

export async function submitRegistration(slug: string, _previous: State, form: FormData): Promise<State> {
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (!student) redirect(`/s/${slug}/register`);
  if (student.status !== "REGISTERED") redirect(`/s/${slug}/status`);
  const template = school.templates[0];
  if (!student.photoKey || !student.signatureKey || !template) {
    return { error: "A photo, signature, and published school template are required." };
  }
  if (form.get("revision") !== String(student.revision) || form.get("template") !== template.id) {
    return { error: "Your draft or card design changed. Reload and review it before submitting." };
  }
  if (!/^[a-z]{3}$/.test(school.feeCurrency) || school.feeAmount <= 0) {
    return { error: "Your school’s card fee is unavailable. Contact your school office." };
  }

  try {
    const ok = await db().$transaction(async (tx) => {
      const updated = await tx.student.updateMany({
        where: { id: student.id, revision: student.revision, status: "REGISTERED" },
        data: { status: "CONFIRMED", templateId: template.id, email: user.email, revision: { increment: 1 } },
      });
      if (!updated.count) return false;
      await tx.payment.create({ data: { studentId: student.id, amount: school.feeAmount, currency: school.feeCurrency } });
      return true;
    });
    if (!ok) return { error: "Your registration changed in another tab. Reload to continue." };
  } catch {
    console.error("Student registration confirmation failed");
    return { error: "We couldn’t confirm your registration. Try again." };
  }
  redirect(`/s/${slug}/status`);
}

export async function checkStudentPayment(slug: string) {
  const { school, user } = await authorizedSchool(slug);
  const student = await db().student.findUnique({
    where: { schoolId_userId: { schoolId: school.id, userId: user.id } },
    select: { status: true, payment: { select: { id: true, stripeSessionId: true, paidAt: true } } },
  });
  if (student?.status !== "CONFIRMED" || !student.payment) return;
  try {
    await reconcileCheckout(student.payment);
  } catch (error) {
    console.error("Student checkout reconciliation failed", error instanceof Error ? error.name : "Error");
  }
}

export async function startCheckout(slug: string): Promise<State> {
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (!student || student.status === "REGISTERED") redirect(`/s/${slug}/register`);
  if (student.status === "PAID") redirect(`/s/${slug}/status`);

  let destination;
  try {
    destination = await checkoutForStudent(student.id, school.slug, student.email);
  } catch {
    console.error("Student Stripe Checkout failed");
    return { error: "Checkout is temporarily unavailable. Try again shortly." };
  }
  redirect(destination);
}
