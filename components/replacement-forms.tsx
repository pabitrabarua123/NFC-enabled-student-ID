"use client";

import { useActionState } from "react";
import { reviewReplacement } from "@/app/platform/actions";
import { requestReplacement } from "@/app/s/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

export function RequestReplacementForm({ slug, issueId }: { slug: string; issueId: string }) {
  const [state, submit, pending] = useActionState(requestReplacement.bind(null, slug, issueId), {});
  return (
    <form className="form-fields" action={submit} onReset={(event) => event.preventDefault()}>
      <label className="field">
        <span>Why do you need a replacement?</span>
        <textarea name="reason" rows={4} maxLength={300} required />
      </label>
      <ActionFeedback error={state.error} />
      <button className="button button-primary" disabled={pending}>{pending ? "Submitting…" : "Request replacement"}</button>
    </form>
  );
}

export function ReviewReplacementForm({ id, student, departments }: {
  id: string;
  student?: { fullName: string; registrationNumber: string; departmentId: string; revision: number };
  departments?: { id: string; name: string }[];
}) {
  const [state, submit, pending] = useActionState(reviewReplacement.bind(null, id), {});
  return (
    <form className="form-fields" action={submit} onReset={(event) => event.preventDefault()}>
      <input type="hidden" name="decision" value={student ? "APPROVED" : "DECLINED"} />
      {student && (
        <>
          <input type="hidden" name="revision" value={student.revision} />
          <label className="field">
            <span>Full name</span><input name="fullName" defaultValue={student.fullName} maxLength={90} required />
          </label>
          <label className="field">
            <span>Registration number</span><input name="registrationNumber" defaultValue={student.registrationNumber} maxLength={40} required />
          </label>
          <label className="field">
            <span>Department</span>
            <select name="departmentId" defaultValue={student.departmentId} required>
              {departments?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </>
      )}
      <label className="field">
        <span>{student ? "Note to student (optional)" : "Reason for declining"}</span>
        <textarea name="note" rows={3} maxLength={300} required={!student} />
      </label>
      <ActionFeedback error={state.error} />
      <button className={student ? "button button-primary" : "button button-danger"} disabled={pending}>
        {pending ? "Saving…" : student ? "Approve and queue replacement" : "Decline request"}
      </button>
    </form>
  );
}
