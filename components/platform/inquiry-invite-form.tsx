"use client";

import { useActionState } from "react";
import { inviteInquiryContact } from "@/app/platform/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function InquiryInviteForm({ id, schools }: { id: string; schools: { name: string; slug: string }[] }) {
  const [state, submit, pending] = useActionState(inviteInquiryContact.bind(null, id), {});
  return (
    <form action={submit} className="form-fields" onReset={(event) => event.preventDefault()}>
      <label className="field">
        <span>School to invite the contact to</span>
        <select name="school" defaultValue="" required>
          <option value="" disabled>Choose a school</option>
          {schools.map(({ name, slug }) => <option key={slug} value={slug}>{name} ({slug})</option>)}
        </select>
      </label>
      <ActionFeedback error={state.error} message={state.message} />
      <button type="submit" className="button button-primary" disabled={pending}>
        {pending ? "Sending invitation…" : "Send School Admin invitation"}
      </button>
    </form>
  );
}
