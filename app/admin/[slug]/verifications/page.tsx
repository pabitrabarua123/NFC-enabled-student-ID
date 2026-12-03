import { Pager, readPage, SchoolAdminShell } from "@/components/school-admin/shell";
import { db } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/school-admin";
import { verificationLabels, verificationMethods } from "@/lib/verification-labels";

const pageSize = 25;

export default async function VerificationLog({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const where = { schoolId: school.id };
  const total = await db().cardVerification.count({ where });
  const page = Math.min(readPage((await searchParams).page), Math.max(1, Math.ceil(total / pageSize)));
  const checks = await db().cardVerification.findMany({
    where, orderBy: [{ checkedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize,
  });

  return (
    <SchoolAdminShell school={school} section="verifications">
      <header className="page-heading admin-heading">
        <p className="eyebrow">School Admin</p>
        <h1>Verification log</h1>
        <p>Review card checks recorded by guards at {school.name}.</p>
      </header>
      <section className="panel admin-table-panel">
        {checks.length ? (
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Card verification history">
            <table className="admin-table">
              <thead><tr><th scope="col">Time (UTC)</th><th scope="col">Guard</th><th scope="col">Method</th><th scope="col">Outcome</th><th scope="col">Card UID</th></tr></thead>
              <tbody>
                {checks.map((check) => (
                  <tr key={check.id}>
                    <td><time dateTime={check.checkedAt.toISOString()}>{check.checkedAt.toISOString().slice(0, 19).replace("T", " ")}</time></td>
                    <td>{check.guardEmail}</td>
                    <td>{verificationMethods[check.method]}</td>
                    <td><span className="admin-status">{verificationLabels[check.outcome]}</span></td>
                    <td className="font-mono">{check.uid ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-empty">No card checks recorded yet.</p>}
        <Pager href={`/admin/${slug}/verifications`} page={page} total={total} size={pageSize} />
      </section>
    </SchoolAdminShell>
  );
}
