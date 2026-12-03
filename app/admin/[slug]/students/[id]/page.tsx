import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SchoolAdminShell } from "@/components/school-admin/shell";
import { StudentCorrectionForm } from "@/components/school-admin/student-form";
import { findAdminStudent, requireSchoolAdmin } from "@/lib/school-admin";

export default async function SchoolStudentPage({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { slug, id } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const student = await findAdminStudent(school.id, id);
  if (!student) notFound();
  const issue = student.issues[0];
  const locked = Boolean(issue && issue.status !== "PAID");
  const saved = (await searchParams).saved === "1";
  const api = `/api/admin/${slug}`;

  return (
    <SchoolAdminShell school={school} section="">
      <header className="page-heading admin-heading">
        <Link className="back-link" href={`/admin/${slug}`}>Back to students</Link>
        <h1>{student.fullName}</h1>
        <p>{student.registrationNumber} · {student.department.name}</p>
      </header>
      {saved && <p className="notice admin-notice" role="status">{issue ? "Changes saved. The print queue will show this card when the new image is ready." : "Changes saved."}</p>}
      <div className="workspace-grid admin-details-grid">
        <section className="panel form-panel">
          <h2>Student details</h2>
          {locked ? (
            <p className="notice">The physical card has advanced past printing. Requests to change these details require a reissue.</p>
          ) : (
            <StudentCorrectionForm key={student.revision} slug={slug} id={id} departments={school.departments} details={{
              fullName: student.fullName, registrationNumber: student.registrationNumber, departmentId: student.departmentId, revision: student.revision,
            }} />
          )}
        </section>
        <section className="panel form-panel">
          <h2>Application and card</h2>
          <dl className="details-list">
            <div><dt>Account email</dt><dd>{student.email}</dd></div>
            <div><dt>Payment</dt><dd>{student.payment?.paidAt ? "Confirmed" : "Awaiting payment"}</dd></div>
            <div><dt>Print image</dt><dd>{issue?.printKey ? "Generated" : issue ? "Preparing" : "Pending payment"}</dd></div>
            {issue?.uid && <div><dt>UID</dt><dd>{issue.uid}</dd></div>}
          </dl>
          <div className="admin-student-media">
            {student.photoKey && <figure><Image unoptimized width={96} height={120} alt="Student portrait" src={`${api}/student-photo?id=${id}&revision=${student.revision}`} /><figcaption>Portrait</figcaption></figure>}
            {student.signatureKey && <figure><Image unoptimized width={150} height={45} alt="Student signature" src={`${api}/student-signature?id=${id}&revision=${student.revision}`} /><figcaption>Signature</figcaption></figure>}
          </div>
          {issue?.status === "PAID" && issue.printKey && <a className="button button-small button-outline" href={`${api}/print-card?id=${issue.id}`}>Download card PNG</a>}
        </section>
      </div>
    </SchoolAdminShell>
  );
}
