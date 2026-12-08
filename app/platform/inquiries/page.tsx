import Link from "next/link";
import { PlatformShell } from "@/components/platform/shell";
import { Pager, readPage } from "@/components/school-admin/shell";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

const pageSize = 25;

export default async function SchoolInquiries({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePlatformAdmin();
  const total = await db().schoolInquiry.count();
  const page = Math.min(readPage((await searchParams).page), Math.max(1, Math.ceil(total / pageSize)));
  const inquiries = await db().schoolInquiry.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: pageSize, skip: (page - 1) * pageSize,
    select: { id: true, schoolName: true, fullName: true, email: true, createdAt: true },
  });

  return (
    <PlatformShell tab="/platform/inquiries">
      <header className="page-heading admin-heading">
        <p className="eyebrow">Super Admin</p>
        <h1>School inquiries</h1>
        <p>Review contacts from the homepage and follow up about school onboarding.</p>
      </header>
      <section className="panel admin-table-panel">
        {inquiries.length ? (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="School inquiries">
            <table className="admin-table">
              <thead><tr><th scope="col">School</th><th scope="col">Contact</th><th scope="col">Work email</th><th scope="col">Received (UTC)</th></tr></thead>
              <tbody>{inquiries.map(({ id, schoolName, fullName, email, createdAt }) => (
                <tr key={id}>
                  <td><Link className="admin-name" href={`/platform/inquiries/${id}`}>{schoolName}</Link></td>
                  <td>{fullName}</td><td className="break-all">{email}</td>
                  <td><time dateTime={createdAt.toISOString()}>{createdAt.toISOString().slice(0, 10)}</time></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="admin-empty">School inquiries will appear here.</p>}
        <Pager href="/platform/inquiries" page={page} total={total} size={pageSize} />
      </section>
    </PlatformShell>
  );
}
