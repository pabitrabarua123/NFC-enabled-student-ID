import Link from "next/link";
import { SchoolSettingsForm } from "@/components/platform/school-forms";
import { PlatformShell } from "@/components/platform/shell";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export default async function NewSchool() {
  await requirePlatformAdmin();
  return (
    <PlatformShell tab="/platform/schools">
      <header className="page-heading admin-heading">
        <Link className="back-link" href="/platform/schools">Back to schools</Link>
        <h1>New school</h1>
        <p>Create the school, then add its departments and invite a School Admin.</p>
      </header>
      <section className="panel form-panel platform-form-width">
        <SchoolSettingsForm />
      </section>
    </PlatformShell>
  );
}
