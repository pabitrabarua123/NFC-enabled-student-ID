import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PlatformShell } from "@/components/platform/shell";
import { ReviewReplacementForm } from "@/components/replacement-forms";
import { cardStatusLabel } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { replacementLabels } from "@/lib/replacements";

export default async function ReplacementReview({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const request = await db().replacementRequest.findUnique({
    where: { id },
    include: {
      originalIssue: true,
      replacementIssue: { select: { id: true, issueNumber: true } },
      student: { include: { school: { include: { departments: { orderBy: { name: "asc" } } } } } },
    },
  });
  if (!request) notFound();
  const { student, originalIssue, replacementIssue } = request;
  const reviewer = request.reviewedBy && await db().platformAdmin.findUnique({
    where: { authUserId: request.reviewedBy }, select: { email: true },
  });
  const pending = request.status === "PENDING";

  return (
    <PlatformShell tab="/platform/replacements">
      <header className="page-heading admin-heading">
        <Link className="back-link" href="/platform/replacements">Back to replacements</Link>
        <h1>{student.fullName}</h1>
        <p>{student.school.name} · {student.registrationNumber}</p>
      </header>
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>Replacement request</h2>
          <dl className="details-list">
            <div><dt>Request status</dt><dd>{replacementLabels[request.status]}</dd></div>
            <div><dt>Original card</dt><dd><Link className="back-link" href={`/platform/cards/${originalIssue.id}`}>Issue #{originalIssue.issueNumber}</Link></dd></div>
            <div><dt>Original card status</dt><dd>{cardStatusLabel(originalIssue)}</dd></div>
            <div><dt>Original UID</dt><dd>{originalIssue.uid ?? "Unassigned"}</dd></div>
            <div><dt>Requested (UTC)</dt><dd>{request.createdAt.toISOString().slice(0, 10)}</dd></div>
            {request.reviewedAt && <div><dt>Reviewed (UTC)</dt><dd>{request.reviewedAt.toISOString().slice(0, 10)}{reviewer ? ` · ${reviewer.email}` : ""}</dd></div>}
            {replacementIssue && <div><dt>Replacement card</dt><dd><Link className="back-link" href={`/platform/cards/${replacementIssue.id}`}>Issue #{replacementIssue.issueNumber}</Link></dd></div>}
          </dl>
          <h3 className="font-extrabold">Reason for request</h3>
          <p className="break-words">{request.reason}</p>
          {request.decisionNote && <p className="notice break-words">{request.decisionNote}</p>}
        </section>
        {pending && (
          <section className="panel form-panel">
            <h2>Approve and reissue</h2>
            <p>Confirm the student details. Approval revokes the original card and queues the replacement using the existing payment, photo, and signature.</p>
            <ReviewReplacementForm
              id={id}
              student={{ fullName: student.fullName, registrationNumber: student.registrationNumber, departmentId: student.departmentId, revision: student.revision }}
              departments={student.school.departments.map(({ id, name }) => ({ id, name }))}
            />
          </section>
        )}
        {pending && (
          <section className="panel form-panel">
            <h2>Decline request</h2>
            <ReviewReplacementForm id={id} />
          </section>
        )}
      </div>
    </PlatformShell>
  );
}
