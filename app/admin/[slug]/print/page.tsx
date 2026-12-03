import { Download } from "lucide-react";
import Link from "next/link";
import { Pager, readPage, SchoolAdminShell } from "@/components/school-admin/shell";
import { snapshotSchema } from "@/lib/card";
import { db } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/school-admin";
import { printReadyWhere } from "@/lib/school-print";

const size = 25;

export default async function SchoolPrintPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { slug } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const where = printReadyWhere(school.id);
  const total = await db().cardIssue.count({ where });
  const page = Math.min(readPage((await searchParams).page), Math.max(1, Math.ceil(total / size)));
  const rows = await db().cardIssue.findMany({
    where, take: size, skip: (page - 1) * size,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, studentId: true, snapshot: true, template: { select: { version: true } } },
  });

  return (
    <SchoolAdminShell school={school} section="print">
      <header className="page-heading admin-heading">
        <p className="eyebrow">School Admin</p><h1>Print queue</h1>
        <p>Cards appear here when payment is confirmed and the PNG is ready.</p>
      </header>
      <section className="panel admin-table-panel">
        <div className="admin-toolbar">
          <strong>{total} {total === 1 ? "card" : "cards"} ready</strong>
          <a className="button button-small button-primary" href={`/api/admin/${slug}/print-list`}><Download size={17} aria-hidden />Export CSV</a>
        </div>
        {rows.length ? (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Print-ready students">
            <table className="admin-table">
              <thead><tr><th scope="col">Student</th><th scope="col">Registration</th><th scope="col">Department</th><th scope="col">Design</th><th scope="col">Print file</th></tr></thead>
              <tbody>
                {rows.map((row) => {
                  const card = snapshotSchema.parse(row.snapshot);
                  return <tr key={row.id}>
                    <td><Link className="admin-name" href={`/admin/${slug}/students/${row.studentId}`}>{card.fullName}</Link></td>
                    <td>{card.registrationNumber}</td><td>{card.department}</td><td>Version {row.template.version}</td>
                    <td><a className="back-link" href={`/api/admin/${slug}/print-card?id=${row.id}`}>Download PNG</a></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-empty">No cards are ready to print yet.</p>}
        <Pager href={`/admin/${slug}/print`} page={page} total={total} size={size} />
      </section>
    </SchoolAdminShell>
  );
}
