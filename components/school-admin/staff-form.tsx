"use client";

import { ChevronDown, Mail } from "lucide-react";
import { useActionState, useState } from "react";
import { sendStaffInvitation } from "@/app/admin/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function StaffInviteForm({ slug, departments }: { slug: string; departments: { id: string; name: string }[] }) {
  const [role, setRole] = useState("DEPARTMENT_ADMIN");
  const [state, submit, pending] = useActionState(sendStaffInvitation.bind(null, slug), {});
  return (
    <form className="form-fields" onReset={(event) => event.preventDefault()} action={submit}>
      <label className="field"><span>Work email</span><input type="email" name="email" autoComplete="off" maxLength={254} required placeholder="name@school.edu" /></label>
      <div className="field"><label htmlFor="invite-role">Role</label><span className="select-wrap">
        <select id="invite-role" name="role" value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="DEPARTMENT_ADMIN">Department Admin</option><option value="SECURITY_GUARD">Security Guard</option>
        </select><ChevronDown size={18} aria-hidden />
      </span></div>
      {role === "DEPARTMENT_ADMIN" && (
        <div className="field"><label htmlFor="invite-department">Department</label><span className="select-wrap">
          <select id="invite-department" name="departmentId" required defaultValue="">
            <option value="" disabled>Choose a department</option>
            {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select><ChevronDown size={18} aria-hidden />
        </span></div>
      )}
      <ActionFeedback error={state.error} message={state.message} />
      <button className="button button-primary" type="submit" disabled={pending}><Mail size={17} aria-hidden />{pending ? "Sending invitation…" : "Send invitation"}</button>
    </form>
  );
}
