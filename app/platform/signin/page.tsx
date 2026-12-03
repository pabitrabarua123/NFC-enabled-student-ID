import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminAuthForm } from "@/components/school-admin/auth-form";
import { Portal } from "@/components/shell";
import { appConfigured } from "@/lib/env";
import { platformAccess } from "@/lib/platform-admin";

export default async function SuperAdminSignIn({ searchParams }: { searchParams: Promise<{ mode?: string; link?: string }> }) {
  const query = await searchParams;
  const resetting = query.mode === "reset";
  const configured = appConfigured();
  if (configured && !resetting && !query.link && await platformAccess()) redirect("/platform");

  return (
    <Portal school="Super Admin" platform>
      <section className="panel single-panel auth-panel">
        <div className="step-icon"><LockKeyhole size={21} aria-hidden /></div>
        <h1>{resetting ? "Reset your Super Admin password" : "Super Admin sign in"}</h1>
        {configured ? (
          <>
            <p>{resetting ? "Enter the email for your Super Admin account." : "Sign in to manage schools and card issuance."}</p>
            {query.link === "expired" && <p className="notice notice-error" role="alert">This link is expired or invalid. Request a fresh reset link and open it in the same browser.</p>}
            {query.link === "no-access" && <p className="notice notice-error" role="alert">This portal requires a Super Admin invitation.</p>}
            <AdminAuthForm key={String(resetting)} mode={resetting ? "reset" : "signin"} />
            <div className="account-links">
              <Link href={resetting ? "/platform/signin" : "/platform/signin?mode=reset"}>{resetting ? "Back to sign in" : "Forgot password?"}</Link>
            </div>
          </>
        ) : <p>Start the local demo with <code>npm run dev:demo</code>, or configure your Supabase development environment.</p>}
      </section>
    </Portal>
  );
}
