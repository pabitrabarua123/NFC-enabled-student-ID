import { notFound, redirect } from "next/navigation";
import { GuardVerifier } from "@/components/guard-verifier";
import { Portal } from "@/components/shell";
import { guardAccess } from "@/lib/guard-verification";

export default async function GuardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await guardAccess(slug);
  if (!access) notFound();
  if (!access.account) redirect(`/admin/${slug}/signin`);
  if (!access.scope) notFound();

  return (
    <Portal school={access.school.name} slug={slug} signedIn staff>
      <header className="page-heading admin-heading">
        <p className="eyebrow">Security Guard</p>
        <h1>Verify a student card</h1>
        <p>Scan the card or enter its 10-digit UID. Compare the portrait with the person presenting the card.</p>
      </header>
      <GuardVerifier key={slug} slug={slug} />
    </Portal>
  );
}
