import Link from "next/link";
import { notFound } from "next/navigation";
import { DepartmentForm, SchoolAdminInviteForm, SchoolSettingsForm } from "@/components/platform/school-forms";
import { PlatformShell } from "@/components/platform/shell";
import { cardFeeInput } from "@/lib/card-fee";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export default async function PlatformSchool({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requirePlatformAdmin();
  const { slug } = await params;
  const school = await db().school.findUnique({
    where: { slug },
    include: {
      departments: { orderBy: { name: "asc" } },
      staff: { where: { role: "SCHOOL_ADMIN" }, orderBy: { email: "asc" } },
    },
  });
  if (!school) notFound();
  const settings = {
    slug, name: school.name, active: school.active,
    fee: cardFeeInput(school.feeAmount, school.feeCurrency), currency: school.feeCurrency.toUpperCase(),
  };

  return (
    <PlatformShell tab="/platform/schools">
      <header className="page-heading admin-heading platform-heading">
        <div><Link className="back-link" href="/platform/schools">Back to schools</Link><h1>{school.name}</h1><p>{school.slug} · {school.active ? "Access enabled" : "Access disabled"}</p></div>
        {school.active && <Link href={`/s/${slug}`} className="button button-outline">Student registration</Link>}
      </header>
      {(await searchParams).saved === "1" && <p className="notice admin-notice" role="status">School settings saved.</p>}
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>School settings</h2>
          <p>Fee changes apply to applications confirmed after the update.</p>
          <SchoolSettingsForm key={`${school.name}/${school.feeAmount}/${school.feeCurrency}/${String(school.active)}`} school={settings} />
        </section>
        <section className="panel form-panel">
          <h2>Departments</h2>
          <div className="platform-departments">
            {school.departments.map((department) => <DepartmentForm key={department.id} slug={slug} department={department} />)}
            <DepartmentForm slug={slug} />
          </div>
        </section>
        <section className="panel form-panel">
          <h2>School Admin access</h2>
          {school.staff.length > 0 && <dl className="details-list">
            {school.staff.map((member) => <div key={member.id}><dt>{member.email}</dt><dd>{member.acceptedAt ? "Active" : member.invitedAt ? "Invited" : "Pending"}</dd></div>)}
          </dl>}
          {school.active ? <SchoolAdminInviteForm slug={slug} /> : <p>Enable the school to invite an administrator.</p>}
        </section>
      </div>
    </PlatformShell>
  );
}
