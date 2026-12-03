import { BadgeCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { AdminAuthForm } from "@/components/school-admin/auth-form";
import { Portal } from "@/components/shell";
import { appUrl } from "@/lib/env";
import { platformAccess } from "@/lib/platform-admin";

export default async function AcceptSuperAdmin({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  if (typeof code === "string" && code) {
    const callback = new URLSearchParams({ code, redirect_to: appUrl("/platform/accept") });
    redirect(`/auth/confirm?${callback}`);
  }
  const access = await platformAccess();
  if (!access) redirect("/platform/signin?link=no-access");
  return (
    <Portal school="Super Admin" signedIn platform>
      <section className="panel single-panel auth-panel">
        <div className="step-icon"><BadgeCheck size={21} aria-hidden /></div>
        <h1>Set your Super Admin password</h1>
        <p>{access.account.email}</p>
        <AdminAuthForm mode="accept" />
      </section>
    </Portal>
  );
}
