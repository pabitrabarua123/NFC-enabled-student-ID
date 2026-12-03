"use client";

import { useActionState, useState } from "react";
import { changeCard } from "@/app/platform/actions";
import { ActionFeedback } from "@/components/action-feedback";
import { useNfcScan } from "@/components/use-nfc-scan";

const actionText = { print: "Mark physically printed", uid: "Save UID", pickup: "Mark awaiting pickup", revoke: "Revoke card" };

export function CardTransitionForm({ id, revision, renderVersion, intent, uid, expiry, nfcSerial }: {
  id: string; revision: number; renderVersion: number; intent: keyof typeof actionText; uid?: string; expiry?: string; nfcSerial?: string;
}) {
  const [state, submit, pending] = useActionState(changeCard.bind(null, id), {});
  const [serial, setSerial] = useState(nfcSerial ?? "");
  const nfc = useNfcScan();
  return (
    <form className="form-fields" action={submit} onReset={(event) => event.preventDefault()}>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="renderVersion" value={renderVersion} />
      {intent === "uid" && (
        <>
          <label className="field"><span>Factory NFC UID</span><input name="uid" defaultValue={uid} type="text" inputMode="numeric" autoComplete="off" pattern="[0-9]{10}" maxLength={10} required /><small>Enter all 10 digits, including zeros at the start.</small></label>
          <label className="field">
            <span>Web NFC serial (optional)</span>
            <input name="nfcSerial" value={serial} onChange={(event) => setSerial(event.target.value)} maxLength={95}
              autoComplete="off" spellCheck={false} placeholder="04:A1:02:B3" />
            <small>Use the serial reported by the browser for this physical card.</small>
          </label>
          <div>
            <button type="button" className="button button-small button-outline" disabled={pending}
              onClick={() => nfc.scanning ? nfc.stop() : void nfc.scan((value) => { if (value) setSerial(value); })}>
              {nfc.scanning ? "Cancel scan" : "Read NFC serial"}
            </button>
            {nfc.message && <p className="notice" role="status">{nfc.message}</p>}
          </div>
          <label className="field"><span>Expiry date (optional)</span><input type="date" name="expiresOn" defaultValue={expiry} /></label>
        </>
      )}
      {intent === "revoke" && <label className="field"><span>Revocation reason</span><textarea name="reason" rows={3} required maxLength={300} /></label>}
      <ActionFeedback error={state.error} />
      <button type="submit" className={intent === "revoke" ? "button button-danger" : "button button-primary"} disabled={pending || nfc.scanning}>
        {pending ? "Saving…" : actionText[intent]}
      </button>
    </form>
  );
}
