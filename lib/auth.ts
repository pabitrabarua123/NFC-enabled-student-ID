import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requiredEnv } from "@/lib/env";

export async function auth() {
  const jar = await cookies();
  return createServerClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_PUBLISHABLE_KEY"),
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(values) {
          try {
            for (const { name, value, options } of values) jar.set(name, value, options);
          } catch {
            // Server Components read cookies. The Next.js proxy writes refreshes.
          }
        },
      },
    },
  ).auth;
}

export async function currentAccount() {
  const { data: { user }, error } = await (await auth()).getUser();
  if (error || !user?.email_confirmed_at || !user.email) return null;
  return { id: user.id, email: user.email };
}

export const currentStudent = currentAccount;
