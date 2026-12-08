"use client";

import { useActionState } from "react";
import { inviteSchoolAdmin, saveDepartment, savePlatformSchool } from "@/app/platform/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function SchoolSettingsForm({ school, initialName }: {
  school?: { slug: string; name: string; fee: string; currency: string; active: boolean };
  initialName?: string;
}) {
  const [state, submit, pending] = useActionState(savePlatformSchool.bind(null, school?.slug ?? ""), {});
  return (
    <form className="form-fields" action={submit} onReset={(event) => event.preventDefault()}>
      <label className="field"><span>School name</span><input name="name" defaultValue={school?.name ?? initialName} required minLength={2} maxLength={100} /></label>
      {!school && <label className="field"><span>School slug</span><input name="slug" required maxLength={65} placeholder="greenwood-academy" autoCapitalize="none" /><small>The slug appears in registration links.</small></label>}
      <div className="design-dimensions">
        <label className="field"><span>Card fee</span><input name="fee" inputMode="decimal" defaultValue={school?.fee ?? ""} placeholder="5.00" required maxLength={14} /></label>
        <label className="field"><span>Currency code</span><input name="currency" defaultValue={school?.currency ?? "USD"} maxLength={3} required autoCapitalize="characters" /></label>
      </div>
      <label className="platform-checkbox"><input type="checkbox" name="active" defaultChecked={school?.active ?? true} /> Enable school access</label>
      <ActionFeedback error={state.error} />
      <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : school ? "Save school" : "Create school"}</button>
    </form>
  );
}

export function DepartmentForm({ slug, department }: { slug: string; department?: { id: string; name: string } }) {
  const [state, submit, pending] = useActionState(saveDepartment.bind(null, slug, department?.id ?? ""), {});
  return (
    <form action={submit} className="platform-inline-form">
      <label className="field">
        <span className={department ? "sr-only" : undefined}>{department ? `Department name for ${department.name}` : "New department name"}</span>
        <input name="name" defaultValue={department?.name ?? ""} required minLength={2} maxLength={100} placeholder="Engineering" />
      </label>
      <button className="button button-small button-outline" type="submit" disabled={pending}>{department ? "Save name" : "Add department"}</button>
      <ActionFeedback error={state.error} message={state.message} />
    </form>
  );
}

export function SchoolAdminInviteForm({ slug }: { slug: string }) {
  const [state, submit, pending] = useActionState(inviteSchoolAdmin.bind(null, slug), {});
  return (
    <form className="form-fields" action={submit} onReset={(event) => event.preventDefault()}>
      <label className="field"><span>Work email</span><input type="email" name="email" required maxLength={254} placeholder="admin@example.com" /></label>
      <ActionFeedback error={state.error} message={state.message} />
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? "Sending invitation…" : "Invite School Admin"}</button>
    </form>
  );
}
