import { Camera, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LandingArt, Portal } from "@/components/shell";
import { appConfigured } from "@/lib/env";
import { findSchool } from "@/lib/student";
import { formatFee } from "@/lib/validation";

export default async function SchoolHome({ params }: { params: Promise<{ slug: string }> }) {
  if (!appConfigured()) return null;
  const { slug } = await params;
  const school = await findSchool(slug);
  if (!school) notFound();

  return (
    <Portal school={school.name} slug={slug}>
      <section className="landing-grid">
        <div className="landing-copy">
          <p className="eyebrow">{school.name} · Student portal</p>
          <h1>Apply for your student ID.</h1>
          <p className="intro">Have your registration number and a signature image ready. You’ll take your ID photo during registration.</p>
          <div className="school-facts">
            <span><Camera size={17} aria-hidden /> Camera access required</span>
            <span><ShieldCheck size={17} aria-hidden /> Card fee {formatFee(school.feeAmount, school.feeCurrency)}</span>
          </div>
          <div className="button-row">
            <Link className="button button-primary" href={`/s/${slug}/signup`}>Create student account</Link>
            <Link className="button button-outline" href={`/s/${slug}/signin`}>Sign in</Link>
          </div>
        </div>
        <LandingArt school={school.name} />
      </section>
    </Portal>
  );
}
