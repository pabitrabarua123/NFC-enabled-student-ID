import { Check, CircleDollarSign, Clock3, Printer } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RefreshStatus, StripeCheckout } from "@/components/checkout-actions";
import { Progress } from "@/components/progress";
import { Portal } from "@/components/shell";
import { cardStatusLabel } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { appConfigured, localDemoService } from "@/lib/env";
import { authorizedSchool, findStudent } from "@/lib/student";
import { formatFee } from "@/lib/validation";

export default async function StatusPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  if (!appConfigured()) return null;
  const { slug } = await params;
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (!student || student.status === "REGISTERED") redirect(`/s/${slug}/register`);
  const payment = student.payment;
  const isPaid = student.status === "PAID" && Boolean(payment?.paidAt);
  const issue = student.issues[0];
  const replacementPending = isPaid && Boolean(await db().replacementRequest.findFirst({
    where: { studentId: student.id, status: "PENDING" }, select: { id: true },
  }));
  const printReady = Boolean(issue?.printKey);
  const printFailed = issue?.jobs[0]?.status === "FAILED";
  const printStatus = issue && issue.status !== "PAID"
    ? cardStatusLabel(issue)
    : printReady ? "Print-ready card generated" : "Preparing your card for printing";
  const checkout = (await searchParams).payment;
  const checkPayment = !isPaid && Boolean(payment?.stripeSessionId);
  const fulfilling = checkPayment && checkout === "return";
  const Icon = isPaid ? Check : fulfilling ? Clock3 : CircleDollarSign;

  return (
    <Portal school={school.name} slug={slug} signedIn>
      <Progress current={2} />
      <div className="page-heading">
        <h1>{isPaid ? "Your student ID status" : fulfilling ? "Confirming your payment" : "Pay for your student ID"}</h1>
        <p>{isPaid ? "Follow your card’s progress below." : fulfilling ? "We’re checking your payment with Stripe." : "Your application is confirmed. Pay the card fee to start production."}</p>
      </div>
      <div className="workspace-grid status-grid">
        <section className="panel form-panel">
          <div className="status-header">
            <span className="step-icon"><Icon size={22} aria-hidden /></span>
            <div>
              <h2>{isPaid ? "Payment confirmed" : fulfilling ? "Payment verification" : "Payment due"}</h2>
              {payment && <p className="fee">{formatFee(payment.amount, payment.currency)}</p>}
            </div>
          </div>
          {isPaid ? (
            <p>We’ve received your payment and queued your card for printing.</p>
          ) : (
            <>
              {checkout === "cancelled" && <p className="notice" role="status">Checkout was closed. You can return to Stripe when you’re ready.</p>}
              {fulfilling && <p className="notice" role="status">If you completed checkout, it can take a moment for Stripe to confirm.</p>}
              {fulfilling ? <Link className="back-link mt-3 inline-block" href={`/s/${slug}/status`}>Return to payment options</Link>
                : <StripeCheckout slug={slug} demo={Boolean(localDemoService())} />}
            </>
          )}
        </section>
        <section className="panel form-panel">
          <h2>Card progress</h2>
          <dl className="details-list">
            <div><dt>Student</dt><dd>{student.fullName}</dd></div>
            <div><dt>Registration number</dt><dd>{student.registrationNumber}</dd></div>
            <div><dt>Department</dt><dd>{student.department.name}</dd></div>
            {issue && <div><dt>Card issue</dt><dd>#{issue.issueNumber}</dd></div>}
          </dl>
          <div className="print-indicator"><Printer size={20} aria-hidden />
            <span>{isPaid ? printFailed ? "Card preparation delayed" : printStatus : "Awaiting payment"}</span>
          </div>
          {printFailed && <p className="notice notice-error" role="status">Your payment is confirmed. Contact your school office about the card delay.</p>}
          {replacementPending && <p className="notice">Replacement requested. See your request for updates.</p>}
          <RefreshStatus slug={slug} checkPayment={checkPayment} automatic={fulfilling || (isPaid && issue?.status === "PAID" && !printReady && !printFailed)} />
          {isPaid && <Link className="button button-small button-outline mt-4" href={`/s/${slug}/replacement`}>Card replacement</Link>}
        </section>
      </div>
    </Portal>
  );
}
