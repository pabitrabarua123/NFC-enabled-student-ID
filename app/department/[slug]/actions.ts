"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activateDepartmentCard, departmentAccess } from "@/lib/department-activation";

export async function confirmPickup(
  slug: string,
  uid: string,
  id: string,
  revision: number,
  _state: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  const access = await departmentAccess(slug);
  if (!access?.scope) return { error: "Department Admin access is required." };
  if (form.get("confirmed") !== "on") return { error: "Confirm the student’s identity before you activate the card." };

  const result = await activateDepartmentCard(access.scope, uid, id, revision);
  if (result.error) return result;
  revalidatePath(`/s/${slug}/status`);
  revalidatePath(`/platform/cards/${id}`);
  redirect(`/department/${slug}?uid=${uid}&activated=1`);
}
