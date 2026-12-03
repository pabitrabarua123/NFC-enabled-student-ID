"use client";

import { useActionState } from "react";
import { finishStaffAccount, staffAccess } from "@/app/admin/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

import { platformSignIn } from "@/app/platform/actions";

const button = { signin: "Sign in", reset: "Send reset link", accept: "Save password" };

export function AdminAuthForm({ slug, mode }: { slug?: string; mode: keyof typeof button }) {
  const action = slug
    ? mode === "accept" ? finishStaffAccount.bind(null, slug) : staffAccess.bind(null, slug, mode)
    : platformSignIn.bind(null, mode);
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form className="form-fields" action={submit}>
      {mode !== "accept" && <label className="field"><span>Work email</span><input type="email" autoComplete="email" name="email" maxLength={254} required /></label>}
      {mode !== "reset" && (
        <div className="field">
          <label htmlFor="staff-password">{mode === "accept" ? "New password" : "Password"}</label>
          <input id="staff-password" name="password" type="password" autoComplete={mode === "accept" ? "new-password" : "current-password"} minLength={8} maxLength={72} required />
          {mode === "accept" && <small>Use at least 8 characters.</small>}
        </div>
      )}
      <ActionFeedback error={state.error} message={state.message} />
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? "Please wait…" : button[mode]}</button>
    </form>
  );
}
