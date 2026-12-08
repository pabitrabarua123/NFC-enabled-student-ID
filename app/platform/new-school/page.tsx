import Link from "next/link";
import { z } from "zod";
import { SchoolSettingsForm } from "@/components/platform/school-forms";
import { PlatformShell } from "@/components/platform/shell";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export default async function NewSchool({ searchParams }: { searchParams: Promise<{ inquiry?: string }> }) {
  await requirePlatformAdmin();
  const id = z.uuid().safeParse((await searchParams).inquiry);
  const inquiry = id.success ? await db().schoolInquiry.findUnique({ where: { id: id.data }, select: { schoolName: true } }) : null;
  return (
    <PlatformShell tab="/platform/schools">
      <header className="page-heading admin-heading">
        <Link className="back-link" href="/platform/schools">Back to schools</Link>
        <h1>New school</h1>
        <p>Create the school, then add its departments and invite a School Admin.</p>
      </header>
      <section className="panel form-panel platform-form-width">
        <SchoolSettingsForm initialName={inquiry?.schoolName} />
      </section>
    </PlatformShell>
  );
}
