import { BookOpen, Camera, CircleCheck, CreditCard, GraduationCap, IdCard, Plus, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Portal } from "@/components/shell";

export const dynamic = "force-dynamic";

const steps = [
  { icon: Camera, title: "Apply online", text: "Verify your email, add your school details, and capture a photo for your ID." },
  { icon: CreditCard, title: "Preview and pay", text: "Check your card preview and pay your school’s card fee through Stripe." },
  { icon: IdCard, title: "Pick up your card", text: "Follow your card’s progress and visit your department for pickup and activation." },
];

const questions = [
  { question: "How do I find my school portal?", answer: "Use the registration link from your school. You can also enter your school code on the portal finder. Contact your school’s student services team if you need the link or code." },
  { question: "What do I need to apply?", answer: "Have your school registration number and a signature image ready. You’ll need access to your email and a camera to take your student ID photo." },
  { question: "How do I know when my card is ready?", answer: "Sign in to your school’s student portal and check the card status page. Once the card is awaiting pickup, follow your department’s pickup instructions." },
  { question: "What if I lose my card?", answer: "Sign in to your student portal and request a replacement from the card status page. You can follow the request and see when the new card is ready." },
];

export default function Home() {
  return (
    <Portal marketing>
      <section className="campus-hero" aria-labelledby="home-title">
        <div className="campus-hero-picture">
          <Image src="/campus/hero.webp" alt="Two students walking together on campus"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) calc(100vw - 64px), 1240px" fetchPriority="high" loading="eager" />
        </div>
        <div className="campus-hero-content">
          <p className="campus-kicker"><GraduationCap size={19} aria-hidden /> Student ID platform</p>
          <h1 id="home-title">Your student ID,<br /><em>ready for campus.</em></h1>
          <p>Apply for your card online, preview it before you pay, and check when it’s ready to collect.</p>
          <div className="button-row">
            <Link className="button campus-button-lime" href="/portals">Get your student ID</Link>
            <Link className="button campus-button-glass" href="#how-it-works">See how it works</Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="campus-steps campus-section" aria-labelledby="steps-title">
        <div className="campus-section-heading">
          <p className="eyebrow">How it works</p>
          <h2 id="steps-title">From application to pickup</h2>
        </div>
        <ol className="campus-step-grid">
          {steps.map(({ icon: Icon, title, text }) => (
            <li key={title} className="campus-step">
              <span className="campus-step-icon"><Icon size={24} strokeWidth={1.75} aria-hidden /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="students" className="campus-feature campus-section" aria-labelledby="students-title">
        <div className="campus-feature-photo campus-student-photo">
          <Image src="/campus/students.webp" alt="A student working on a laptop in the campus library"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) 50vw, 635px" />
        </div>
        <div className="campus-feature-copy">
          <p className="eyebrow"><BookOpen size={17} aria-hidden /> For students</p>
          <h2 id="students-title">Know where your card stands.</h2>
          <ul className="campus-checklist">
            <li><CircleCheck aria-hidden /> Save your application and review your card preview.</li>
            <li><CircleCheck aria-hidden /> Check payment, printing, and pickup from your account.</li>
            <li><CircleCheck aria-hidden /> Request a replacement if your card is lost or damaged.</li>
          </ul>
          <Link className="button button-outline" href="/portals?mode=signin">Open student portal</Link>
        </div>
      </section>

      <section id="schools" className="campus-feature campus-feature-inverse campus-section" aria-labelledby="schools-title">
        <div className="campus-feature-copy">
          <p className="eyebrow"><ShieldCheck size={18} aria-hidden /> For schools</p>
          <h2 id="schools-title">Manage cards from printing to entry.</h2>
          <p>School teams can manage card designs and printing, activate cards at pickup, and verify cards at the gate by NFC or manual UID.</p>
          <Link className="button button-primary" href="/portals?mode=staff">Staff sign-in</Link>
        </div>
        <div className="campus-feature-photo campus-staff-photo">
          <Image src="/campus/staff.webp" alt="Campus staff checking a student ID at a school entrance"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) 50vw, 635px" />
        </div>
      </section>

      <section id="faq" className="campus-faq campus-section" aria-labelledby="faq-title">
        <div className="campus-section-heading">
          <h2 id="faq-title">Frequently asked questions</h2>
        </div>
        <div className="campus-faq-items">
          {questions.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}<Plus size={21} strokeWidth={1.75} aria-hidden /></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="campus-next" aria-labelledby="next-title">
        <div>
          <h2 id="next-title">Ready to apply?</h2>
          <p>Open your school’s portal to start or continue your application.</p>
        </div>
        <Link className="button campus-button-lime" href="/portals">Find your school</Link>
      </section>
    </Portal>
  );
}
