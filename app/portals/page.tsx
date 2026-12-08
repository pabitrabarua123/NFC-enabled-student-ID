import type { Metadata } from "next";
import Link from "next/link";
import { Portal } from "@/components/shell";
import { SchoolPortalForm } from "@/components/school-portal-form";
import { appConfigured, localDemoService } from "@/lib/env";
import { portalModes, type PortalMode } from "./options";

export const metadata: Metadata = { title: "Find your school" };

export default async function FindYourSchool({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const requested = (await searchParams).mode;
  const mode = typeof requested === "string" && Object.hasOwn(portalModes, requested) ? requested as PortalMode : "apply";
  const { label, next } = portalModes[mode];

  return (
    <Portal marketing>
      <div className="portal-finder">
        <header className="campus-section-heading">
          <h1>Find your school</h1>
          <p>Use the school code or Campus ID link provided by your school.</p>
        </header>
        <div className="form-panel panel">
          <nav className="admin-nav portal-finder-nav" aria-label="Portal options">
            {Object.entries(portalModes).map(([key, { tab }]) => (
              <Link key={key} href={`/portals?mode=${key}`} aria-current={key === mode ? "page" : undefined}>{tab}</Link>
            ))}
          </nav>
          <h2 className="mt-6">{label}</h2>
          {appConfigured()
            ? <SchoolPortalForm key={mode} mode={mode} next={next} />
            : <p className="notice" role="status">Start the local demo with <code>npm run dev:demo</code> to try the school portals.</p>}
          {localDemoService() && <p className="mt-4">Use <strong>demo-academy</strong> to try the demo school.</p>}
        </div>
      </div>
    </Portal>
  );
}
