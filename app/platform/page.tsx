import Link from "next/link";
import { PlatformShell } from "@/components/platform/shell";
import { cardStatusLabels } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { formatFee } from "@/lib/validation";

type Revenue = { id: string; slug: string; name: string; currency: string; amount: bigint; payments: bigint };

export default async function PlatformOverview() {
  await requirePlatformAdmin();
  const [schools, active, students, ready, cardStates, revenue] = await Promise.all([
    db().school.count(),
    db().school.count({ where: { active: true } }),
    db().student.count(),
    db().cardIssue.count({ where: { status: "PAID", printKey: { not: null } } }),
    db().cardIssue.groupBy({ by: ["status"], _count: { _all: true } }),
    db().$queryRaw<Revenue[]>`
      SELECT school.id, school.slug, school.name, payment.currency,
             SUM(payment.amount)::bigint AS amount, COUNT(*)::bigint AS payments
      FROM student_id."Payment" payment
      JOIN student_id."Student" student ON student.id = payment."studentId"
      JOIN student_id."School" school ON school.id = student."schoolId"
      WHERE payment."paidAt" IS NOT NULL
      GROUP BY school.id, payment.currency
      ORDER BY school.name, payment.currency
    `,
  ]);

  return (
    <PlatformShell tab="/platform">
      <header className="page-heading admin-heading">
        <p className="eyebrow">Super Admin</p><h1>Platform overview</h1>
      </header>
      <dl className="platform-metrics">
        <div className="panel"><dt>Active schools</dt><dd>{active} <small>of {schools}</small></dd></div>
        <div className="panel"><dt>Student applications</dt><dd>{students}</dd></div>
        <div className="panel"><dt>Ready to print</dt><dd>{ready}</dd></div>
        <div className="panel"><dt>Card issues</dt><dd>{cardStates.reduce((sum, row) => sum + row._count._all, 0)}</dd></div>
      </dl>
      <div className="workspace-grid platform-overview-grid">
        <section className="panel admin-table-panel">
          <h2 className="admin-panel-title">Gross confirmed revenue</h2>
          {revenue.length ? <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Gross revenue by school and currency">
            <table className="admin-table">
              <thead><tr><th scope="col">School</th><th scope="col">Payments</th><th scope="col">Gross amount</th></tr></thead>
              <tbody>{revenue.map((row) => <tr key={`${row.id}:${row.currency}`}>
                <td><Link className="admin-name" href={`/platform/schools/${row.slug}`}>{row.name}</Link></td>
                <td>{String(row.payments)}</td><td>{formatFee(Number(row.amount), row.currency)}</td>
              </tr>)}</tbody>
            </table>
          </div> : <p className="admin-empty">Confirmed payments will appear here by school and currency.</p>}
        </section>
        <section className="panel form-panel">
          <h2>Card issues by status</h2>
          <dl className="details-list">{Object.entries(cardStatusLabels).map(([status, label]) => (
            <div key={status}><dt>{label}</dt><dd>{cardStates.find((row) => row.status === status)?._count._all ?? 0}</dd></div>
          ))}</dl>
        </section>
      </div>
    </PlatformShell>
  );
}
