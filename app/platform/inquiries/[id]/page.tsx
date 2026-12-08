import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { InquiryInviteForm } from "@/components/platform/inquiry-invite-form";
import { PlatformShell } from "@/components/platform/shell";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export default async function SchoolInquiry({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [inquiry, schools] = await Promise.all([
    db().schoolInquiry.findUnique({ where: { id } }),
    db().school.findMany({ where: { active: true }, orderBy: [{ name: "asc" }, { slug: "asc" }], select: { slug: true, name: true } }),
  ]);
  if (!inquiry) notFound();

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
          <p>Choose an active school to invite this contact as a School Admin.</p>
          {schools.length > 0 && <InquiryInviteForm id={id} schools={schools} />}
          <Link className="back-link mt-4 inline-block" href={`/platform/new-school?inquiry=${id}`}>Create a school first</Link>
        </section>
      </div>
    </PlatformShell>
  );
}
