"use client";

import { useActionState } from "react";
import { submitSchoolInquiry } from "@/app/contact-actions";
import { ActionFeedback } from "@/components/action-feedback";

export function SchoolContactForm({ compact = false, labelledBy }: { compact?: boolean; labelledBy: string }) {
  const [state, submit, pending] = useActionState(submitSchoolInquiry, {});
  if (state.message) return <ActionFeedback message={state.message} />;

  return (
    <form action={submit} aria-labelledby={labelledBy}
      className={compact ? "form-fields school-contact-form school-contact-form-compact" : "form-fields school-contact-form"}
      onReset={(event) => event.preventDefault()}>
      <div className="school-contact-fields">
        <label className="field">
          <span>Your name</span>
          <input name="fullName" autoComplete="name" minLength={2} maxLength={90} required />
        </label>
        <label className="field">
          <span>School name</span>
          <input name="schoolName" autoComplete="organization" minLength={2} maxLength={100} required />
        </label>
        <label className="field school-contact-email">
          <span>Work email</span>
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
      </div>
      {!compact && (
        <label className="field">
          <span>What would you like to discuss? <small>(optional)</small></span>
          <textarea name="message" rows={3} maxLength={1000} />
        </label>
      )}
      <div className="school-contact-trap" aria-hidden="true">
        <label>Leave this field empty<input name="contact_reference" autoComplete="off" tabIndex={-1} /></label>
      </div>
      <p className="school-contact-note">We’ll use your email to respond to this inquiry.</p>
      <ActionFeedback error={state.error} />
      <button type="submit" className="button button-primary" disabled={pending}>
        {pending ? "Sending inquiry…" : "Send inquiry"}
      </button>
    </form>
  );
}
