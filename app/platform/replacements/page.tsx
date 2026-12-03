import Link from "next/link";
import { PlatformShell } from "@/components/platform/shell";
import { Pager, readPage } from "@/components/school-admin/shell";
import { ReplacementStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { replacementLabels } from "@/lib/replacements";

const pageSize = 20;
const choices = { PENDING: "Pending", APPROVED: "Approved", DECLINED: "Declined", all: "All requests" };

export default async function ReplacementQueue({ searchParams }: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await requirePlatformAdmin();
  const query = await searchParams;
  const status = typeof query.status === "string" && Object.hasOwn(choices, query.status)
    ? query.status as keyof typeof choices : "PENDING";
  const where = status === "all" ? {} : { status: ReplacementStatus[status] };
  const total = await db().replacementRequest.count({ where });
  const page = Math.min(readPage(query.page), Math.max(1, Math.ceil(total / pageSize)));
  const requests = await db().replacementRequest.findMany({
    where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
    include: {
      student: { select: { fullName: true, registrationNumber: true, school: { select: { name: true } } } },
      originalIssue: { select: { uid: true, issueNumber: true } },
    },
  });

  return (
    <PlatformShell tab="/platform/replacements">
      <header className="page-heading admin-heading">
        <p className="eyebrow">Super Admin</p><h1>Card replacements</h1>
        <p>Review requests and send approved replacements to the print queue.</p>
      </header>
      <section className="panel admin-table-panel">
        <div className="admin-toolbar">
          <form action="/platform/replacements" className="platform-filters">
            <label className="field"><span>Request status</span>
              <select name="status" defaultValue={status}>
                {Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button className="button button-primary">Apply filter</button>
          </form>
        </div>
        {requests.length ? (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Replacement requests">
            <table className="admin-table">
              <thead><tr><th scope="col">Student</th><th scope="col">School</th><th scope="col">Original card</th><th scope="col">Status</th><th scope="col">Requested (UTC)</th></tr></thead>
              <tbody>
                {requests.map(({ id, student, originalIssue, status, createdAt }) => (
                  <tr key={id}>
                    <td><Link className="admin-name" href={`/platform/replacements/${id}`}>{student.fullName}</Link><small>{student.registrationNumber}</small></td>
                    <td>{student.school.name}</td>
                    <td>Issue #{originalIssue.issueNumber}<small>{originalIssue.uid ?? "UID unassigned"}</small></td>
                    <td><span className="admin-status">{replacementLabels[status]}</span></td>
                    <td>{createdAt.toISOString().slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-empty">No replacement requests match this filter.</p>}
        <Pager href={`/platform/replacements?status=${status}`} page={page} total={total} size={pageSize} />
      </section>
    </PlatformShell>
  );
}
