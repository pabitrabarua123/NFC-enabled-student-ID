import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestReplacementForm } from "@/components/replacement-forms";
import { Portal } from "@/components/shell";
import { cardStatusLabel } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { appConfigured } from "@/lib/env";
import { canRequestReplacement, replacementLabels } from "@/lib/replacements";
import { authorizedSchool, findStudent } from "@/lib/student";

export default async function StudentReplacement({ params }: { params: Promise<{ slug: string }> }) {
  if (!appConfigured()) return null;
  const { slug } = await params;
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (!student || student.status !== "PAID" || !student.payment?.paidAt) redirect(`/s/${slug}/status`);
  const requests = await db().replacementRequest.findMany({
    where: { studentId: student.id },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: { originalIssue: { select: { issueNumber: true } }, replacementIssue: { select: { issueNumber: true } } },
  });
  const issue = student.issues[0];
  const pending = requests.some((request) => request.status === "PENDING");

  return (
    <Portal school={school.name} slug={slug} signedIn>
      <header className="page-heading">
        <Link className="back-link" href={`/s/${slug}/status`}>Back to card status</Link>
        <h1>Card replacement</h1>
        <p>Request a new card if your printed card is lost, damaged, or has incorrect details.</p>
      </header>
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>{pending ? "Replacement requested" : "Request a replacement"}</h2>
          {issue && <dl className="details-list">
            <div><dt>Current issue</dt><dd>#{issue.issueNumber}</dd></div>
            <div><dt>Card status</dt><dd>{cardStatusLabel(issue)}</dd></div>
          </dl>}
          {pending ? <p>You’ll see the decision here. Your card keeps its current status while the request is under review.</p>
            : issue && canRequestReplacement(issue) ? <RequestReplacementForm slug={slug} issueId={issue.id} />
            : <p>You can request a replacement once your current card has been printed.</p>}
        </section>
        <section className="panel form-panel">
          <h2>Request history</h2>
          {requests.length ? (
            <ol className="mt-3 space-y-4">
              {requests.map((request) => (
                <li key={request.id} className="border-b border-emerald-950/10 pb-4 last:border-0 last:pb-0">
                  <h3 className="font-extrabold">{replacementLabels[request.status]}</h3>
                  <p className="mt-1 text-sm">Issue #{request.originalIssue.issueNumber} · {request.createdAt.toISOString().slice(0, 10)} UTC</p>
                  <p className="mt-2 break-words">{request.reason}</p>
                  {request.decisionNote && <p className="notice break-words">{request.decisionNote}</p>}
                  {request.replacementIssue && <p className="mt-2">Replacement issue #{request.replacementIssue.issueNumber}</p>}
                </li>
              ))}
            </ol>
          ) : <p>Your requests will appear here.</p>}
        </section>
      </div>
    </Portal>
  );
}
