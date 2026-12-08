"use client";

import { ArrowRight, Building2, Mail, Send, UserRound } from "lucide-react";
import { useActionState } from "react";
import { submitSchoolInquiry } from "@/app/contact-actions";
import { ActionFeedback } from "@/components/action-feedback";

const contactFields = [
  { name: "fullName", label: "Your name", demoLabel: "Your Name", placeholder: "Enter your name", icon: UserRound, autoComplete: "name", type: "text", minLength: 2, maxLength: 90 },
  { name: "schoolName", label: "School name", demoLabel: "Organization", placeholder: "Enter your organization", icon: Building2, autoComplete: "organization", type: "text", minLength: 2, maxLength: 100 },
  { name: "email", label: "Work email", demoLabel: "Work Email", placeholder: "you@company.com", icon: Mail, autoComplete: "email", type: "email", minLength: undefined, maxLength: 254 },
] as const;

const formClasses = {
  full: "form-fields school-contact-form",
  compact: "form-fields school-contact-form school-contact-form-compact",
  "gate-demo": "form-fields school-contact-form gate-demo-form",
};

export function SchoolContactForm({ variant = "full", labelledBy }: { variant?: keyof typeof formClasses; labelledBy: string }) {
  const [state, submit, pending] = useActionState(submitSchoolInquiry, {});
  if (state.message) return <ActionFeedback message={state.message} />;
  const gateDemo = variant === "gate-demo";
  const submitText = gateDemo ? "Send Demo Request" : "Send inquiry";

  return (
    <form action={submit} aria-labelledby={labelledBy} className={formClasses[variant]}
      onReset={(event) => event.preventDefault()}>
      <div className="school-contact-fields">
        {contactFields.map(({ name, label, demoLabel, placeholder, icon: Icon, ...input }) => (
          <label key={name} className={name === "email" ? "field school-contact-email" : "field"}>
            <span>{gateDemo ? demoLabel : label}{gateDemo && <span className="gate-demo-required" aria-hidden="true"> *</span>}</span>
            <span className={gateDemo ? "gate-demo-input" : undefined}>
              {gateDemo && <Icon size={23} strokeWidth={1.9} aria-hidden="true" />}
              <input name={name} placeholder={gateDemo ? placeholder : undefined} {...input} required />
            </span>
          </label>
        ))}
      </div>
      {variant === "full" && (
        <label className="field">
          <span>What would you like to discuss? <small>(optional)</small></span>
          <textarea name="message" rows={3} maxLength={1000} />
        </label>
      )}
      <div className="school-contact-trap" aria-hidden="true">
        <label>Leave this field empty<input name="contact_reference" autoComplete="off" tabIndex={-1} /></label>
      </div>
      <p className={gateDemo ? "sr-only" : "school-contact-note"}>We’ll use your email to respond to this inquiry.</p>
      <ActionFeedback error={state.error} />
      <button type="submit" className={gateDemo ? "button gate-demo-submit" : "button button-primary"} disabled={pending}>
        {gateDemo && <Send size={22} aria-hidden="true" />}
        {pending ? "Sending inquiry…" : submitText}
        {gateDemo && <ArrowRight size={22} aria-hidden="true" />}
      </button>
    </form>
  );
}
