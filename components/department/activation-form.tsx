"use client";

import { useActionState } from "react";
import { confirmPickup } from "@/app/department/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function ActivationForm({ slug, uid, id, revision }: { slug: string; uid: string; id: string; revision: number }) {
  const [state, action, pending] = useActionState(confirmPickup.bind(null, slug, uid, id, revision), {});
  return (
    <form action={action} className="form-fields">
      <label className="flex items-start gap-3 text-sm font-semibold">
        <input name="confirmed" type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-emerald-800" />
        <span>I checked the photo and student details against the person collecting this card.</span>
      </label>
      <ActionFeedback error={state.error} />
      <button className="button button-primary" disabled={pending}>{pending ? "Activating…" : "Activate card"}</button>
    </form>
  );
}
