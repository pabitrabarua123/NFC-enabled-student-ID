import { KeyRound, LockKeyhole, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { Portal } from "@/components/shell";
import { currentStudent } from "@/lib/auth";
import { appConfigured, appUrl } from "@/lib/env";
import { findSchool } from "@/lib/student";

const messages = {
  signup: { icon: UserRoundPlus, title: "Create your student account", intro: "Verify your email to save your application and track your card." },
  signin: { icon: LockKeyhole, title: "Sign in to Campus ID", intro: "Continue your application or check your card’s progress." },
  forgot: { icon: KeyRound, title: "Reset your password", intro: "Enter the email address you used for your student account." },
  reset: { icon: KeyRound, title: "Choose a new password", intro: "Use the new password the next time you sign in." },
};

export default async function AccountPage({ params, searchParams }: {
  params: Promise<{ slug: string; mode: string }>;
  searchParams: Promise<{ link?: string; code?: string }>;
}) {
  if (!appConfigured()) return null;
  const { slug, mode } = await params;
  if (mode !== "signup" && mode !== "signin" && mode !== "forgot" && mode !== "reset") notFound();
  const school = await findSchool(slug);
  if (!school) notFound();
  const query = await searchParams;
  if (mode === "reset" && typeof query.code === "string" && query.code) {
    const callback = new URLSearchParams({ code: query.code, redirect_to: appUrl(`/s/${slug}/reset`) });
    redirect(`/auth/confirm?${callback}`);
  }
  const student = await currentStudent();
  const expired = query.link === "expired";
  if (student && mode !== "reset" && !expired) redirect(`/s/${slug}/register`);
  const { icon: Icon, title, intro } = messages[mode];

  return (
    <Portal school={school.name} slug={slug} signedIn={Boolean(student)}>
      <section className="panel single-panel auth-panel">
        <Link className="back-link" href={`/s/${slug}`}>Back to {school.name}</Link>
        <div className="step-icon"><Icon size={21} aria-hidden /></div>
        <h1>{title}</h1>
        <p>{intro}</p>
        {expired && <p className="notice notice-error" role="alert">That email link is invalid or expired. Try signing in or requesting a new link.</p>}
        {mode === "reset" && !student ? (
          <Link className="button button-primary" href={`/s/${slug}/forgot`}>Request a reset link</Link>
        ) : (
          <AccountForm mode={mode} slug={slug} />
        )}
        {mode === "signin" && (
          <div className="account-links">
            <Link href={`/s/${slug}/forgot`}>Forgot your password?</Link>
            <Link href={`/s/${slug}/signup`}>Create an account</Link>
          </div>
        )}
        {(mode === "signup" || mode === "forgot") && <Link className="back-link" href={`/s/${slug}/signin`}>Back to sign in</Link>}
      </section>
    </Portal>
  );
}
