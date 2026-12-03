"use client";

import { CreditCard, ScanLine, ShieldAlert, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import { checkCard } from "@/app/guard/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";
import { useNfcScan } from "@/components/use-nfc-scan";
import type { VerificationMethod } from "@/generated/prisma/enums";
import { verificationLabels } from "@/lib/verification-labels";

type Result = NonNullable<Awaited<ReturnType<typeof checkCard>>["result"]>;

function VerificationResult({ slug, result }: { slug: string; result: Result }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const active = result.outcome === "ACTIVE";
  const Icon = active ? ShieldCheck : ShieldAlert;
  return (
    <section className="panel form-panel" aria-live="polite" aria-atomic="true">
      <div className={`flex items-center gap-3 rounded-xl border p-4 ${active
        ? "border-emerald-300 bg-emerald-50 text-emerald-950"
        : "border-rose-200 bg-rose-50 text-rose-950"}`}>
        <Icon size={28} aria-hidden />
        <div>
          <h2>{verificationLabels[result.outcome]}</h2>
          <p className="text-sm">{active ? "Admit only after matching the portrait." : "Access denied"}</p>
        </div>
      </div>
      {result.student ? (
        <div className="mt-5 flex flex-wrap items-start gap-x-5">
          {photoFailed ? <p className="notice notice-error" role="alert">Portrait unavailable. Verify again before admitting the cardholder.</p>
            : <Image src={`/api/guard/${slug}/portrait?check=${result.id}`} alt="Student portrait" width={132} height={156}
                unoptimized className="h-39 w-33 rounded-xl object-cover" onError={() => setPhotoFailed(true)} />}
          <dl className="details-list min-w-48 flex-1">
            <div><dt>Student</dt><dd>{result.student.name}</dd></div>
            <div><dt>Registration number</dt><dd>{result.student.registration}</dd></div>
            <div><dt>Department</dt><dd>{result.student.department}</dd></div>
            <div><dt>Card UID</dt><dd className="font-mono whitespace-nowrap">{result.uid}</dd></div>
          </dl>
        </div>
      ) : <p>No matching card could be verified at this school. Check the 10-digit UID and try again.</p>}
    </section>
  );
}

export function GuardVerifier({ slug }: { slug: string }) {
  const [uid, setUid] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const running = useRef(false);
  const nfc = useNfcScan();

  async function verify(method: VerificationMethod, identifier: string | null) {
    if (running.current) return;
    running.current = true;
    setChecking(true);
    setError("");
    setResult(null);
    try {
      const response = await checkCard(slug, method, identifier);
      if (response.result) setResult(response.result);
      else setError(response.error ?? "Verification is unavailable. Try again.");
    } catch {
      setError("Verification is unavailable. Check your connection and try again.");
    } finally {
      running.current = false;
      setChecking(false);
    }
  }

  function verifyManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    nfc.stop();
    void verify("MANUAL", uid);
  }

  function scanCard() {
    if (nfc.scanning) {
      nfc.stop();
      return;
    }
    setResult(null);
    setError("");
    setUid("");
    void nfc.scan((serial) => { void verify("NFC", serial); });
  }

  return (
    <div className="workspace-grid" aria-busy={checking}>
      <section className="panel form-panel">
        <h2>Check a card</h2>
        <form onSubmit={verifyManual} className="form-fields">
          <label className="field">
            <span>10-digit factory UID</span>
            <input name="uid" type="text" inputMode="numeric" maxLength={64} autoComplete="off" required disabled={checking} value={uid}
              onChange={(event) => { setUid(event.target.value); setResult(null); setError(""); }} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button className="button button-primary" type="submit" disabled={checking}>
              <CreditCard size={17} aria-hidden />{checking ? "Verifying…" : "Verify UID"}
            </button>
            <button className="button button-outline" type="button" disabled={checking} onClick={scanCard}>
              <ScanLine size={17} aria-hidden />{nfc.scanning ? "Cancel scan" : "Scan NFC"}
            </button>
          </div>
          {nfc.message && <p className="notice" role="status">{nfc.message}</p>}
          <ActionFeedback error={error || undefined} />
        </form>
      </section>
      {result && <VerificationResult key={result.id} slug={slug} result={result} />}
    </div>
  );
}
