import { Camera, CreditCard, IdCard } from "lucide-react";
import Link from "next/link";
import { LandingArt, Portal } from "@/components/shell";
import { appConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

const steps = [
  { icon: Camera, title: "Create your application", text: "Add your student details, take a photo, and upload your signature." },
  { icon: CreditCard, title: "Review and pay", text: "Check your card preview and pay the school’s fee through Stripe." },
  { icon: IdCard, title: "Track your card", text: "Sign in to follow your card’s progress after payment." },
];

export default function Home() {
  const configured = appConfigured();
  return (
    <Portal>
      <section className="landing-grid">
        <div className="landing-copy">
          <p className="eyebrow">Student portal</p>
          <h1>Your student ID, from application to pickup.</h1>
          <p className="intro">Apply online, preview your card, and follow its progress in one place.</p>
          {configured ? (
            <>
              <div className="button-row">
                <Link className="button button-primary" href="/s/demo-academy/signup">Create student account</Link>
                <Link className="button button-outline" href="/s/demo-academy">Demo Academy</Link>
              </div>
              <p className="landing-note">If your school sent you a registration link, use that link to apply.</p>
            </>
          ) : (
            <p className="notice" role="status">To try registration, sign-in, and checkout, run <code>npm run dev:demo</code> and open the URL printed in the terminal.</p>
          )}
        </div>
        <LandingArt />
      </section>
      <section aria-label="How to apply" className="step-grid">
        {steps.map(({ icon: Icon, title, text }) => (
          <article key={title} className="step-card">
            <div className="step-icon"><Icon size={21} aria-hidden /></div>
            <div><h2>{title}</h2><p>{text}</p></div>
          </article>
        ))}
      </section>
    </Portal>
  );
}
