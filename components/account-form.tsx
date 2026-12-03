"use client";

import { useActionState } from "react";
import { accessAccount, resetPassword } from "@/app/s/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

const labels = {
  signup: ["Create account", "Creating account…"],
  signin: ["Sign in", "Signing in…"],
  forgot: ["Send reset link", "Sending link…"],
  reset: ["Save password", "Saving password…"],
};

export function AccountForm({ mode, slug }: { mode: keyof typeof labels; slug: string }) {
  const action = mode === "reset" ? resetPassword.bind(null, slug) : accessAccount.bind(null, slug, mode);
  const [state, submit, pending] = useActionState(action, {});

  return (
    <form action={submit} className="form-fields">
      {mode !== "reset" && (
        <label className="field">
          <span>Email address</span>
          <input type="email" name="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} />
        </label>
      )}
      {mode !== "forgot" && (
        <div className="field">
          <label htmlFor="account-password">{mode === "reset" ? "New password" : "Password"}</label>
          <input id="account-password" type="password" name="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={8} maxLength={72} aria-describedby={mode === "signin" ? undefined : "password-hint"} />
          {mode !== "signin" && <small id="password-hint">Use at least 8 characters.</small>}
        </div>
      )}
      <ActionFeedback error={state.error} message={state.message} />
      <button type="submit" className="button button-primary" disabled={pending}>{labels[mode][pending ? 1 : 0]}</button>
    </form>
  );
}
