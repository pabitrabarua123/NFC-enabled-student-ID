import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminAuthForm } from "@/components/school-admin/auth-form";
import { Portal } from "@/components/shell";
import { currentAccount } from "@/lib/auth";
import { appConfigured } from "@/lib/env";
import { claimStaffMembership, staffHome } from "@/lib/school-staff";
import { findSchool } from "@/lib/student";

export default async function StaffSignIn({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string; link?: string }>;
}) {
  const { slug } = await params;
  if (!appConfigured()) {
    return <Portal><section className="panel single-panel"><h1>School Admin setup</h1><p>Start the local demo with <code>npm run dev:demo</code>, or set up your school and Supabase environment.</p></section></Portal>;
  }
  const school = await findSchool(slug);
  if (!school) notFound();
  const query = await searchParams;
  const resetting = query.mode === "reset";
  if (!resetting && !query.link) {
    const account = await currentAccount();
    const membership = account && await claimStaffMembership(school.id, account);
    if (membership) redirect(staffHome(slug, membership.role));
  }

  return (
    <Portal school={school.name} slug={slug} staff>
      <section className="panel single-panel auth-panel">
        <div className="step-icon"><LockKeyhole size={21} aria-hidden /></div>
        <h1>{resetting ? "Reset your staff password" : "Staff sign in"}</h1>
        <p>{resetting ? "Enter your work email for the password reset link." : `Sign in to your staff account at ${school.name}.`}</p>
        {query.link === "expired" && <p className="notice notice-error" role="alert">This staff link is expired or invalid. Request a new reset link and open it in the same browser.</p>}
        {query.link === "no-access" && <p className="notice notice-error" role="alert">Staff access is required for this school. Contact your School Admin for an invitation.</p>}
        <AdminAuthForm key={String(resetting)} slug={slug} mode={resetting ? "reset" : "signin"} />
        <div className="account-links">
          <Link href={`/admin/${slug}/signin${resetting ? "" : "?mode=reset"}`}>{resetting ? "Back to sign in" : "Forgot password?"}</Link>
          <Link href={`/s/${slug}`}>Student portal</Link>
        </div>
      </section>
    </Portal>
  );
}
