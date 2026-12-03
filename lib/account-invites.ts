import { createClient } from "@supabase/supabase-js";
import { sendAppEmail } from "@/lib/app-mail";
import { appUrl, requiredEnv } from "@/lib/env";

export function authAdmin() {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;
}

export async function sendAccountInvitation(
  service: ReturnType<typeof authAdmin>,
  options: { email: string; path: string; subject: string; invitation: string; existingAccount: boolean },
): Promise<{ message?: string; error?: string }> {
  const { email, path, subject, invitation } = options;
  const redirectTo = appUrl(path);
  if (!options.existingAccount) {
    const { error } = await service.inviteUserByEmail(email, { redirectTo });
    if (!error) return { message: "Invitation sent. The recipient can open the link and set a password." };
    const exists = ["email_exists", "user_already_exists"].includes(error.code ?? "")
      || /user already (?:been )?registered|email (?:address )?already exists/i.test(error.message);
    if (!exists) {
      console.error("Account invitation failed", error.code ?? error.name);
      return { error: "Access was saved, but the email could not be sent. Submit the same invitation to retry." };
    }
  }

  const { data, error } = await service.generateLink({ type: "recovery", email, options: { redirectTo } });
  if (error || !data.properties?.hashed_token) {
    console.error("Password setup link failed", error?.code ?? error?.name ?? "Missing token");
    return { error: "Access was saved, but Supabase could not create a password setup link. Try again shortly." };
  }

  const setup = new URL(appUrl("/auth/confirm"));
  setup.searchParams.set("token_hash", data.properties.hashed_token);
  setup.searchParams.set("type", "recovery");
  setup.searchParams.set("redirect_to", redirectTo);
  try {
    await sendAppEmail({
      to: email, subject,
      text: `${invitation} Open this one-time link to accept your invitation and set your password.\n\n${setup.href}`,
    });
  } catch (failure) {
    console.error("Password setup email failed", failure instanceof Error ? failure.name : "Error");
    return { error: "Access was saved. The password setup email could not be sent. Check the app’s SMTP settings and retry." };
  }
  return { message: "Invitation sent. The recipient can open the link and set a password." };
}
