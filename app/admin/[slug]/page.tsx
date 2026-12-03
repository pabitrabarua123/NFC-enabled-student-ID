import { Search } from "lucide-react";
import Link from "next/link";
import { Pager, readPage, SchoolAdminShell } from "@/components/school-admin/shell";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/school-admin";

const size = 25;
const statusLabel = { REGISTERED: "Draft", CONFIRMED: "Awaiting payment", PAID: "Paid" };

export default async function SchoolAdminPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const { slug } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const query = await searchParams;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const where: Prisma.StudentWhereInput = { schoolId: school.id };
  if (term) {
    where.OR = [
      { fullName: { contains: term, mode: "insensitive" } },
      { registrationNumber: { contains: term, mode: "insensitive" } },
      { issues: { some: { uid: { contains: term } } } },
    ];
  }
  const total = await db().student.count({ where });
  const page = Math.min(readPage(query.page), Math.max(1, Math.ceil(total / size)));
  const students = await db().student.findMany({
    where, take: size, skip: (page - 1) * size,
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
    select: {
      id: true, fullName: true, email: true, registrationNumber: true, status: true,
      department: { select: { name: true } },
      issues: { take: 1, orderBy: { issueNumber: "desc" }, select: { printKey: true, uid: true, status: true } },
    },
  });
  const base = `/admin/${slug}`;

  return (
    <SchoolAdminShell school={school} section="">
      <header className="page-heading admin-heading">
        <p className="eyebrow">School Admin</p><h1>Student records</h1>
        <p>Find applications and correct details before cards are printed.</p>
      </header>
      <section className="panel admin-table-panel">
        <div className="admin-toolbar">
          <form action={base} className="admin-search">
            <label htmlFor="student-search" className="sr-only">Name, registration number, or UID</label>
            <input id="student-search" name="q" type="search" maxLength={100} placeholder="Name, registration number, or UID" defaultValue={term} />
            <button className="button button-primary" type="submit"><Search size={17} aria-hidden />Search</button>
            {term && <Link className="back-link" href={base}>Clear</Link>}
          </form>
          <span>{total} {total === 1 ? "student" : "students"}</span>
        </div>
        {students.length ? (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Student records">
            <table className="admin-table">
              <thead><tr><th scope="col">Student</th><th scope="col">Registration</th><th scope="col">Department</th><th scope="col">Status</th><th scope="col">UID</th></tr></thead>
              <tbody>
                {students.map((student) => {
                  const issue = student.issues[0];
                  const label = issue?.status === "PAID" && issue.printKey ? "Ready to print" : statusLabel[student.status];
                  return (
                    <tr key={student.id}>
                      <td><Link className="admin-name" href={`${base}/students/${student.id}`}>{student.fullName}</Link><small>{student.email}</small></td>
                      <td>{student.registrationNumber}</td><td>{student.department.name}</td>
                      <td><span className="admin-status">{label}</span></td><td>{issue?.uid ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-empty">{term ? "No students match your search." : "Applications from this school will appear here."}</p>}
        <Pager href={term ? `${base}?q=${encodeURIComponent(term)}` : base} page={page} total={total} size={size} />
      </section>
    </SchoolAdminShell>
  );
}
