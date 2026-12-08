"use client";

import { useActionState } from "react";
import { inviteInquiryContact } from "@/app/platform/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function InquiryInviteForm({ id, schoolCreated }: { id: string; schoolCreated: boolean }) {
  const [state, submit, pending] = useActionState(inviteInquiryContact.bind(null, id), {});
  return (
    <form action={submit} className="form-fields">
      <ActionFeedback error={state.error} message={state.message} />
      <button type="submit" className="button button-primary" disabled={pending}>
        {pending ? schoolCreated ? "Sending invitation…" : "Setting up school and sending invitation…" : "Send invitation"}
      </button>
    </form>
  );
}
