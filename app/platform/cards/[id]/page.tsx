import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CardTransitionForm } from "@/components/platform/card-transition";
import { PlatformShell } from "@/components/platform/shell";
import { snapshotSchema } from "@/lib/card";
import { cardStatusLabel } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

const historyActions = {
  MARK_PRINTED: "Marked printed",
  ASSIGN_UID: "UID assigned",
  CORRECT_UID: "UID, NFC serial, or expiry updated",
  MARK_PICKUP: "Marked awaiting pickup",
  REVOKE_CARD: "Revoked",
  ACTIVATE_CARD: "Activated at pickup",
};
const historyDetail = z.object({
  previousUid: z.string().nullable().optional(), uid: z.string().nullable().optional(), reason: z.string().optional(),
  previousNfcSerial: z.string().nullable().optional(), nfcSerial: z.string().nullable().optional(),
});

export default async function PlatformCard({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const issue = await db().cardIssue.findUnique({
    where: { id }, include: { student: { select: { school: { select: { id: true, name: true } } } }, template: { select: { version: true } } },
  });
  if (!issue) notFound();

  const history = await db().schoolAudit.findMany({
    where: {
      subjectId: id, schoolId: issue.student.school.id,
      action: { in: ["MARK_PRINTED", "ASSIGN_UID", "CORRECT_UID", "MARK_PICKUP", "REVOKE_CARD", "ACTIVATE_CARD"] },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const actorIds = [...new Set(history.map(({ actorUserId }) => actorUserId))];
  const [admins, staff] = await Promise.all([
    db().platformAdmin.findMany({ where: { authUserId: { in: actorIds } }, select: { authUserId: true, email: true } }),
    db().staffMembership.findMany({
      where: { schoolId: issue.student.school.id, authUserId: { in: actorIds }, role: "DEPARTMENT_ADMIN" },
      select: { authUserId: true, email: true },
    }),
  ]);
  const card = snapshotSchema.parse(issue.snapshot);
  const expiry = issue.expiresOn?.toISOString().slice(0, 10);
  const props = { id, revision: issue.lifecycleRevision, renderVersion: issue.renderVersion };
  const printed = issue.status !== "PAID" && issue.status !== "REVOKED";

  return (
    <PlatformShell tab="/platform/cards">
      <header className="page-heading admin-heading">
        <Link className="back-link" href="/platform/cards?status=all">Back to cards</Link>
        <h1>{card.fullName}</h1><p>{issue.student.school.name} · {card.registrationNumber}</p>
      </header>
      {(await searchParams).saved === "1" && <p className="notice admin-notice" role="status">Card updated.</p>}
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>Card details</h2>
          <dl className="details-list">
            <div><dt>Status</dt><dd>{issue.status === "PAID" && issue.printKey ? "Ready to print" : cardStatusLabel(issue)}</dd></div>
            <div><dt>Issue number</dt><dd>#{issue.issueNumber}</dd></div>
            <div><dt>Department</dt><dd>{card.department}</dd></div>
            <div><dt>Template</dt><dd>Version {issue.template.version}</dd></div>
            <div><dt>NFC UID</dt><dd>{issue.uid ?? "Unassigned"}</dd></div>
            <div><dt>Web NFC serial</dt><dd className="font-mono">{issue.nfcSerial ?? "Unbound"}</dd></div>
            <div><dt>Expiry date</dt><dd>{expiry ?? "No expiry set"}</dd></div>
            {issue.activatedAt && <div><dt>Activated (UTC)</dt><dd>{issue.activatedAt.toISOString().slice(0, 16).replace("T", " ")}</dd></div>}
            {issue.revocationReason && <div><dt>Revocation reason</dt><dd>{issue.revocationReason}</dd></div>}
          </dl>
          <div className="platform-export-actions">
            {issue.printKey && <a className="button button-small button-outline" href={`/api/platform/card?id=${id}`}><Download size={16} aria-hidden />Download card PNG</a>}
            <a className="button button-small button-outline" href={`/api/platform/portrait?id=${id}`}>Download portrait</a>
          </div>
        </section>

        {issue.status === "PAID" && <section className="panel form-panel">
          <h2>Physical printing</h2>
          <p>{issue.printKey ? "Mark the card printed once the physical card is ready." : "The card image is still being prepared. Refresh once rendering is complete."}</p>
          {issue.printKey && <CardTransitionForm key={issue.lifecycleRevision} {...props} intent="print" />}
        </section>}

        {printed && <section className="panel form-panel">
          <h2>{issue.uid ? "Correct UID, NFC serial, or expiry" : "Assign factory UID"}</h2>
          <CardTransitionForm key={`${id}:${issue.lifecycleRevision}`} {...props} intent="uid" uid={issue.uid ?? undefined}
            expiry={expiry} nfcSerial={issue.nfcSerial ?? undefined} />
        </section>}
        {issue.status === "UID_ASSIGNED" && <section className="panel form-panel">
          <h2>School handoff</h2><p>Use this after handing the printed card to the school for pickup.</p>
          <CardTransitionForm key={issue.lifecycleRevision} {...props} intent="pickup" />
        </section>}
        {printed && <section className="panel form-panel">
          <h2>Revoke this card</h2>
          <CardTransitionForm key={issue.lifecycleRevision} {...props} intent="revoke" />
        </section>}
      </div>
      <section className="panel admin-table-panel platform-history">
        <h2 className="admin-panel-title">Card history</h2>
        {history.length ? <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Card history">
          <table className="admin-table">
            <thead><tr><th scope="col">Action</th><th scope="col">Changed by</th><th scope="col">Time (UTC)</th><th scope="col">Details</th></tr></thead>
            <tbody>{history.map((row) => {
              const detail = historyDetail.safeParse(row.detail);
              const values = detail.success ? detail.data : undefined;
              return <tr key={row.id}>
                <td>{historyActions[row.action as keyof typeof historyActions]}</td>
                <td>{(row.action === "ACTIVATE_CARD" ? staff : admins).find((actor) => actor.authUserId === row.actorUserId)?.email ?? row.actorUserId}</td>
                <td>{row.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td>
                  {values?.reason || (values?.uid ? [values.previousUid, values.uid].filter(Boolean).join(" → ") : "—")}
                  {values?.nfcSerial !== undefined && <small>Web NFC serial {values.previousNfcSerial || "unbound"} → {values.nfcSerial || "unbound"}</small>}
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="admin-empty">Issuance changes will appear here.</p>}
      </section>
    </PlatformShell>
  );
}
