import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { ActivationForm } from "@/components/department/activation-form";
import { Portal } from "@/components/shell";
import { cardExpired, cardStatusLabel } from "@/lib/card-issuance";
import { departmentAccess, findDepartmentCard } from "@/lib/department-activation";
import { cardUid } from "@/lib/validation";

export default async function DepartmentPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ uid?: string; activated?: string }>;
}) {
  const { slug } = await params;
  const access = await departmentAccess(slug);
  if (!access) notFound();
  if (!access.account) redirect(`/admin/${slug}/signin`);
  if (!access.scope || !access.department) notFound();

  const query = await searchParams;
  const isLookup = query.uid !== undefined;
  const uid = cardUid.safeParse(query.uid);
  const issue = uid.success ? await findDepartmentCard(access.scope, { uid: uid.data }) : null;
  const canActivate = issue?.status === "AWAITING_PICKUP" && !cardExpired(issue.expiresOn);

  return (
    <Portal school={access.school.name} slug={slug} signedIn staff>
      <header className="page-heading admin-heading">
        <p className="eyebrow">Department Admin · {access.department.name}</p>
        <h1>Card activation</h1>
        <p>Look up the card by UID and verify the student’s identity in person at pickup.</p>
      </header>
      <div className="workspace-grid">
        <section className="panel form-panel">
          <h2>Find a card</h2>
          <form action={`/department/${slug}`} className="form-fields">
            <label className="field">
              <span>10-digit factory UID</span>
              <input name="uid" type="text" inputMode="numeric" pattern="[0-9]{10}" maxLength={10}
                autoComplete="off" required defaultValue={uid.success ? uid.data : ""} key={uid.success ? uid.data : ""} />
            </label>
            <button className="button button-primary">Find card</button>
          </form>
          {isLookup && !uid.success && <p className="notice notice-error" role="alert">Enter the UID as exactly 10 digits, including leading zeros.</p>}
          {uid.success && !issue && <p className="notice" role="status">No matching card was found in your department.</p>}
        </section>
        {issue && uid.success && (
          <section className="panel form-panel">
            <h2>Student and card details</h2>
            {query.activated === "1" && issue.status === "ACTIVATED" && <p className="notice" role="status">Card activated.</p>}
            <div className="mt-3 flex flex-wrap items-start gap-x-5">
              <Image src={`/api/department/${slug}/portrait?id=${issue.id}`} alt="Student portrait" width={132} height={156}
                unoptimized className="h-39 w-33 rounded-xl object-cover" />
              <dl className="details-list min-w-40 flex-1">
                <div><dt>Student</dt><dd>{issue.snapshot.fullName}</dd></div>
                <div><dt>Registration number</dt><dd>{issue.snapshot.registrationNumber}</dd></div>
                <div><dt>Department</dt><dd>{issue.snapshot.department}</dd></div>
                <div><dt>Card status</dt><dd>{cardStatusLabel(issue)}</dd></div>
                <div><dt>Expires (UTC)</dt><dd>{issue.expiresOn?.toISOString().slice(0, 10) ?? "No expiry"}</dd></div>
              </dl>
            </div>
            {canActivate && <ActivationForm key={`${issue.id}:${issue.lifecycleRevision}`} slug={slug} uid={uid.data} id={issue.id} revision={issue.lifecycleRevision} />}
          </section>
        )}
      </div>
    </Portal>
  );
}
