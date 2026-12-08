"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { email } from "@/lib/validation";

type ContactState = { message?: string; error?: string };

const inquiry = z.object({
  schoolName: z.string().trim().min(2, "Enter your school’s name.").max(100),
  fullName: z.string().trim().min(2, "Enter your name.").max(90),
  email: email.transform((address) => address.toLowerCase()),
  message: z.string().trim().max(1000, "Keep your message to 1,000 characters."),
});

export async function submitSchoolInquiry(_state: ContactState, form: FormData): Promise<ContactState> {
  const success = { message: "Thanks for contacting Campus ID. We’ll follow up at the email you provided." };
  if (form.get("contact_reference")) return success;
  if (!appConfigured()) return { error: "The contact form is temporarily unavailable." };

  const parsed = inquiry.safeParse({
    schoolName: form.get("schoolName"), fullName: form.get("fullName"), email: form.get("email"), message: form.get("message") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.path[0] === "email" ? "Enter a valid work email." : parsed.error.issues[0]?.message };
  }

  const { schoolName, fullName, email: address, message } = parsed.data;
  try {
    await db().schoolInquiry.createMany({
      data: [{
        schoolName, fullName, email: address, message: message || null,
        schoolKey: schoolName.replace(/\s+/g, " ").toLowerCase().slice(0, 100),
      }],
      skipDuplicates: true,
    });
    return success;
  } catch {
    console.error("School inquiry could not be saved");
    return { error: "Your inquiry couldn’t be saved. Please try again shortly." };
  }
}
