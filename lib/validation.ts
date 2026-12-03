import { z } from "zod";
import { formatPaymentAmount } from "@/lib/card-fee";

export const schoolSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(65);
export const cardUid = z.string().regex(/^\d{10}$/);
export const email = z.string().trim().email().max(254);
export const password = z.string().min(8, "Use at least 8 characters.").max(72);
export const registrationDetails = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(90),
  registrationNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9 /-]{1,39}$/, "Use 2–40 letters, digits, spaces, slashes or hyphens."),
  departmentId: z.uuid("Choose a department."),
  revision: z.coerce.number().int().min(-1),
});

export function formatFee(amount: number, currency: string) {
  return formatPaymentAmount(amount, currency);
}
