"use server";

import type { VerificationMethod } from "@/generated/prisma/enums";
import { guardAccess, verifyCardForGuard } from "@/lib/guard-verification";

export async function checkCard(slug: string, method: VerificationMethod, identifier: string | null) {
  if (method !== "MANUAL" && method !== "NFC") return { error: "Choose manual entry or NFC scanning." };
  const access = await guardAccess(slug);
  if (!access?.scope) return { error: "Security Guard access is required at this school." };
  try {
    const result = await verifyCardForGuard(access.scope, method, identifier);
    return result ? { result } : { error: "Security Guard access is required at this school." };
  } catch {
    console.error("Card verification could not be recorded");
    return { error: "Verification is unavailable. Try again before admitting the cardholder." };
  }
}
