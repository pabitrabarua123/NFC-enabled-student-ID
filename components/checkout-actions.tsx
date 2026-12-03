"use client";

import { CreditCard } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useTransition } from "react";
import { checkStudentPayment, startCheckout, submitRegistration } from "@/app/s/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function ConfirmRegistration({ slug, revision, template }: { slug: string; revision: number; template: string }) {
  const [state, submit, pending] = useActionState(submitRegistration.bind(null, slug), {});
  return (
    <form action={submit} className="confirmation-form">
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="template" value={template} />
      <ActionFeedback error={state.error} />
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? "Submitting…" : "Confirm and continue to payment"}</button>
    </form>
  );
}

export function StripeCheckout({ slug, demo = false }: { slug: string; demo?: boolean }) {
  const [state, submit, pending] = useActionState(startCheckout.bind(null, slug), {});
  return (
    <form action={submit} className="confirmation-form">
      <ActionFeedback error={state.error} />
      <button className="button button-primary" disabled={pending} type="submit">
        <CreditCard size={19} aria-hidden /> {pending ? "Opening checkout…" : demo ? "Open demo checkout" : "Pay with Stripe"}
      </button>
    </form>
  );
}

export function RefreshStatus({ slug, automatic, checkPayment }: { slug: string; automatic: boolean; checkPayment: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (automatic && checkPayment) {
      startTransition(async () => {
        await checkStudentPayment(slug);
        router.refresh();
      });
    }
  }, [automatic, checkPayment, router, slug]);

  useEffect(() => {
    if (!automatic) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      router.refresh();
      attempts += 1;
      if (attempts >= 12) window.clearInterval(timer);
    }, 2_500);
    return () => window.clearInterval(timer);
  }, [automatic, router]);

  function refresh() {
    startTransition(async () => {
      if (checkPayment) await checkStudentPayment(slug);
      router.refresh();
    });
  }

  return (
    <button className="button button-small button-outline" type="button" disabled={pending} onClick={refresh}>
      {pending ? "Checking status…" : "Refresh status"}
    </button>
  );
}
