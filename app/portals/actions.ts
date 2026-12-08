"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { schoolSlug } from "@/lib/validation";
import type { PortalMode } from "./options";

export async function openSchoolPortal(mode: PortalMode, _state: { error?: string }, form: FormData): Promise<{ error?: string }> {
  if (!appConfigured()) return { error: "School portals are unavailable until the app is configured." };
  const entry = form.get("school");
  if (typeof entry !== "string" || entry.length > 300) return { error: "Enter your school code or portal link." };

  const value = entry.trim();
  let code = value.toLowerCase();
  if (value.startsWith("/") || /^https?:\/\//i.test(value)) {
    const url = URL.parse(value, "https://campus.invalid");
    const match = url?.pathname.match(/^\/(?:s|admin|department|guard)\/([^/]+)(?:\/|$)/);
    code = match?.[1].toLowerCase() ?? "";
  }

  if (!schoolSlug.safeParse(code).success) return { error: "Enter the school code from your Campus ID link." };
  const school = await db().school.findFirst({ where: { slug: code, active: true }, select: { slug: true } });
  if (!school) return { error: "We couldn’t find that school. Check the code or use the link from your school." };

  if (mode === "staff") redirect(`/admin/${school.slug}/signin`);
  redirect(`/s/${school.slug}/${mode === "signin" ? "signin" : "signup"}`);
}
