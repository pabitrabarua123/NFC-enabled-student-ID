import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConfirmRegistration } from "@/components/checkout-actions";
import { Progress } from "@/components/progress";
import { Portal } from "@/components/shell";
import { CARD_HEIGHT, CARD_WIDTH } from "@/lib/card";
import { appConfigured } from "@/lib/env";
import { authorizedSchool, findStudent } from "@/lib/student";
import { formatFee } from "@/lib/validation";

export default async function ReviewPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!appConfigured()) return null;
  const { slug } = await params;
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (student && student.status !== "REGISTERED") redirect(`/s/${slug}/status`);
  if (!student?.photoKey || !student.signatureKey) redirect(`/s/${slug}/register`);
  const template = school.templates[0];

  return (
    <Portal school={school.name} slug={slug} signedIn>
      <Progress current={1} />
      <div className="page-heading">
        <h1>Review your student ID</h1>
        <p>Check the spelling, photo, and signature before you submit.</p>
      </div>
      <div className="workspace-grid review-grid">
        <section className="panel form-panel card-preview-panel">
          <h2>Card preview</h2>
          {template ? (
            <Image className="card-preview" alt="Preview of your student ID card" width={CARD_WIDTH} height={CARD_HEIGHT} unoptimized
              src={`/api/student/${slug}/asset?kind=card&template=${template.id}&revision=${student.revision}`} />
          ) : <p role="status" className="notice notice-error">Your school hasn’t published its card design yet. Check back later.</p>}
        </section>
        <section className="panel form-panel">
          <h2>Application details</h2>
          <dl className="details-list">
            <div><dt>Full name</dt><dd>{student.fullName}</dd></div>
            <div><dt>Registration number</dt><dd>{student.registrationNumber}</dd></div>
            <div><dt>Department</dt><dd>{student.department.name}</dd></div>
            <div><dt>Card fee</dt><dd>{formatFee(school.feeAmount, school.feeCurrency)}</dd></div>
          </dl>
          <p>You can edit your application until you confirm it.</p>
        </section>
      </div>
      <div className="form-actions">
        <Link className="button button-outline" href={`/s/${slug}/register`}>Edit application</Link>
        {template && <ConfirmRegistration slug={slug} revision={student.revision} template={template.id} />}
      </div>
    </Portal>
  );
}
