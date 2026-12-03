"use client";

import { ChevronDown } from "lucide-react";
import { useActionState, useState } from "react";
import { saveStudentCorrection } from "@/app/admin/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";

type Details = { fullName: string; registrationNumber: string; departmentId: string; revision: number };

export function StudentCorrectionForm({ slug, id, details, departments }: {
  slug: string; id: string; details: Details; departments: { id: string; name: string }[];
}) {
  const [fields, setFields] = useState(details);
  const [state, submit, pending] = useActionState(saveStudentCorrection.bind(null, slug, id), {});
  return (
    <form className="form-fields" onReset={(event) => event.preventDefault()} action={submit}>
      <input type="hidden" name="revision" value={fields.revision} />
      <label className="field"><span>Full name</span>
        <input name="fullName" required minLength={2} maxLength={90} value={fields.fullName} onChange={(event) => setFields({ ...fields, fullName: event.target.value })} />
      </label>
      <label className="field"><span>Registration number</span>
        <input name="registrationNumber" required minLength={2} maxLength={40} spellCheck={false} value={fields.registrationNumber} onChange={(event) => setFields({ ...fields, registrationNumber: event.target.value })} />
      </label>
      <div className="field"><label htmlFor="student-department">Department</label><span className="select-wrap">
        <select id="student-department" name="departmentId" value={fields.departmentId} onChange={(event) => setFields({ ...fields, departmentId: event.target.value })} required>
          {departments.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select><ChevronDown size={18} aria-hidden />
      </span></div>
      <label className="field"><span>Replace portrait</span><input name="photo" type="file" accept="image/png,image/jpeg" /><small>Optional JPEG or PNG, up to 2.5 MB.</small></label>
      <label className="field"><span>Replace signature</span><input name="signature" type="file" accept="image/png,image/jpeg" /><small>Optional JPEG or PNG, up to 2.5 MB.</small></label>
      <ActionFeedback error={state.error} message={state.message} />
      <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
