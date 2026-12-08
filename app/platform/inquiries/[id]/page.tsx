import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { InquiryInviteForm } from "@/components/platform/inquiry-invite-form";
import { PlatformShell } from "@/components/platform/shell";
import { db } from "@/lib/db";
import { schoolOnboardingDefaults } from "@/lib/inquiry-onboarding";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { formatFee } from "@/lib/validation";

export default async function SchoolInquiry({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const inquiry = await db().schoolInquiry.findUnique({
    where: { id },
    include: { school: { select: { id: true, slug: true, name: true, active: true, feeAmount: true, feeCurrency: true } } },
  });
  if (!inquiry) notFound();

  const { school } = inquiry;
  const membership = school ? await db().staffMembership.findUnique({
    where: { schoolId_email: { schoolId: school.id, email: inquiry.email.toLowerCase() } },
    select: { role: true, invitedAt: true },
  }) : null;
  const invitedAt = membership?.role === "SCHOOL_ADMIN" ? membership.invitedAt : null;
  const defaults = schoolOnboardingDefaults;

  return (
    <PlatformShell tab="/platform/inquiries">
      <header className="page-heading admin-heading">
        <Link className="back-link" href="/platform/inquiries">Back to school inquiries</Link>
        <h1 className="break-words">{inquiry.schoolName}</h1>
      </header>
      <div className="workspace-grid">
        <section className="panel form-panel min-w-0">
          <h2>Inquiry details</h2>
          <dl className="details-list">
            <div><dt>Contact</dt><dd>{inquiry.fullName}</dd></div>
            <div><dt>Work email</dt><dd><a className="back-link" href={`mailto:${encodeURIComponent(inquiry.email).replace("%40", "@")}`}>{inquiry.email}</a></dd></div>
            <div><dt>Received (UTC)</dt><dd>{inquiry.createdAt.toISOString().slice(0, 16).replace("T", " ")}</dd></div>
          </dl>
          {inquiry.message && <p className="whitespace-pre-wrap break-words">{inquiry.message}</p>}
        </section>
        <section className="panel form-panel min-w-0">
          <h2>Invite this contact</h2>
          {school ? (
            <dl className="details-list">
              <div><dt>School</dt><dd><Link className="back-link" href={`/platform/schools/${school.slug}`}>{school.name}</Link></dd></div>
              <div><dt>Registration slug</dt><dd>{school.slug}</dd></div>
              <div><dt>Card fee</dt><dd>{formatFee(school.feeAmount, school.feeCurrency)}</dd></div>
            </dl>
          ) : (
            <p>Sending the School Admin invitation also sets up the school with a registration link, a {formatFee(defaults.feeAmount, defaults.feeCurrency)} card fee, the {defaults.department} department, and a starter card design.</p>
          )}
          {invitedAt
            ? <p className="notice" role="status">Invitation sent on {invitedAt.toISOString().slice(0, 10)} (UTC).</p>
            : school?.active === false
              ? <p className="notice notice-error">Enable the school in its settings to send the invitation.</p>
              : <InquiryInviteForm id={id} schoolCreated={Boolean(school)} />}
        </section>
      </div>
    </PlatformShell>
  );
}
