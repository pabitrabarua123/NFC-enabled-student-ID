import { BadgeCheck } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { AdminAuthForm } from "@/components/school-admin/auth-form";
import { Portal } from "@/components/shell";
import { currentAccount } from "@/lib/auth";
import { appConfigured, appUrl } from "@/lib/env";
import { roleLabels } from "@/lib/school-admin";
import { claimStaffMembership, staffHome } from "@/lib/school-staff";
import { findSchool } from "@/lib/student";

export default async function AcceptStaffInvite({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ready?: string; code?: string }>;
}) {
  const { slug } = await params;
  if (!appConfigured()) notFound();
  const query = await searchParams;
  if (typeof query.code === "string" && query.code) {
    const callback = new URLSearchParams({ code: query.code, redirect_to: appUrl(`/admin/${slug}/accept`) });
    redirect(`/auth/confirm?${callback}`);
  }
  const [school, account] = await Promise.all([findSchool(slug), currentAccount()]);
  if (!school) notFound();
  if (!account) redirect(`/admin/${slug}/signin?link=expired`);
  const membership = await claimStaffMembership(school.id, account);
  if (!membership) redirect(`/admin/${slug}/signin?link=no-access`);
  const ready = query.ready === "1";
  if (ready && membership.role !== "SECURITY_GUARD") redirect(staffHome(slug, membership.role));

  return (
    <Portal school={school.name} slug={slug} signedIn staff>
      <section className="panel single-panel auth-panel">
        <div className="step-icon"><BadgeCheck size={21} aria-hidden /></div>
        <h1>{ready ? "Staff account ready" : "Set your staff password"}</h1>
        <p>{account.email} · {roleLabels[membership.role]}{membership.department ? ` · ${membership.department.name}` : ""}</p>
        {ready ? (
          <p>Your Security Guard role is assigned. Guard verification opens in Module 5.</p>
        ) : <AdminAuthForm slug={slug} mode="accept" />}
      </section>
    </Portal>
  );
}
