"use client";

import { useActionState } from "react";
import { openSchoolPortal } from "@/app/portals/actions";
import type { PortalMode } from "@/app/portals/options";
import { ActionFeedback } from "@/components/action-feedback";

export function SchoolPortalForm({ mode, next }: { mode: PortalMode; next: string }) {
  const [state, submit, pending] = useActionState(openSchoolPortal.bind(null, mode), {});
  return (
    <form action={submit} className="form-fields" onReset={(event) => event.preventDefault()}>
      <label className="field">
        <span>School code or portal link</span>
        <input name="school" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300} required />
      </label>
      <ActionFeedback error={state.error} />
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? "Finding school…" : next}</button>
    </form>
  );
}
