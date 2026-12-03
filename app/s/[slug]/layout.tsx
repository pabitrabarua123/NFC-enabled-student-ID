import Link from "next/link";
import type { ReactNode } from "react";
import { Portal } from "@/components/shell";
import { appConfigured } from "@/lib/env";

export default function SchoolLayout({ children }: { children: ReactNode }) {
  if (appConfigured()) return children;
  return (
    <Portal>
      <section className="panel single-panel">
        <h1>Student portal setup</h1>
        <p>Run <code>npm run dev:demo</code> to test registration, sign-in, and checkout locally. The terminal prints the demo URL.</p>
        <Link className="button button-outline" href="/">Return home</Link>
      </section>
    </Portal>
  );
}
