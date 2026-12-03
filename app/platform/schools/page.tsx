import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { PlatformShell } from "@/components/platform/shell";
import { Pager, readPage } from "@/components/school-admin/shell";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { formatFee } from "@/lib/validation";

const size = 25;

export default async function PlatformSchools({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requirePlatformAdmin();
  const query = await searchParams;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const where: Prisma.SchoolWhereInput = term ? {
    OR: [{ name: { contains: term, mode: "insensitive" } }, { slug: { contains: term, mode: "insensitive" } }],
  } : {};
  const total = await db().school.count({ where });
  const page = Math.min(readPage(query.page), Math.max(1, Math.ceil(total / size)));
  const schools = await db().school.findMany({
    where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * size, take: size,
    include: { _count: { select: { departments: true, students: true } } },
  });

  return (
    <PlatformShell tab="/platform/schools">
      <header className="page-heading admin-heading platform-heading">
        <div><p className="eyebrow">Super Admin</p><h1>Schools</h1><p>Manage school access, departments, and card fees.</p></div>
        <Link className="button button-primary" href="/platform/new-school"><Plus size={18} aria-hidden />New school</Link>
      </header>
      <section className="panel admin-table-panel">
        <div className="admin-toolbar">
          <form action="/platform/schools" className="admin-search">
            <label htmlFor="school-search" className="sr-only">Search schools</label>
            <input id="school-search" type="search" name="q" defaultValue={term} placeholder="School name or slug" maxLength={100} />
            <button className="button button-outline" type="submit"><Search size={17} aria-hidden />Search</button>
          </form>
          <span>{total} {total === 1 ? "school" : "schools"}</span>
        </div>
        {schools.length ? <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Schools">
          <table className="admin-table">
            <thead><tr><th scope="col">School</th><th scope="col">Student applications</th><th scope="col">Departments</th><th scope="col">Card fee</th><th scope="col">Access</th></tr></thead>
            <tbody>{schools.map((school) => (
              <tr key={school.id}>
                <td><Link className="admin-name" href={`/platform/schools/${school.slug}`}>{school.name}</Link><small>{school.slug}</small></td>
                <td>{school._count.students}</td><td>{school._count.departments}</td>
                <td>{formatFee(school.feeAmount, school.feeCurrency)}</td>
                <td><span className="admin-status">{school.active ? "Enabled" : "Disabled"}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p className="admin-empty">{term ? "No schools match your search." : "Create the first school to get started."}</p>}
        <Pager href={term ? `/platform/schools?q=${encodeURIComponent(term)}` : "/platform/schools"} page={page} total={total} size={size} />
      </section>
    </PlatformShell>
  );
}
