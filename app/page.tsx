import { BookOpen, Check, CircleCheck, ClipboardList, IdCard, Plus, ScanLine, School, Send, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Portal } from "@/components/shell";
import { SchoolContactForm } from "@/components/school-contact-form";

export const dynamic = "force-dynamic";

const steps = [
  { icon: ClipboardList, title: "Enroll students", text: "Give students a school-specific portal to submit details, take an ID photo, and pay the card fee you set." },
  { icon: IdCard, title: "Issue and activate cards", text: "Prepare cards for printing, assign each card’s UID, and have department staff activate it at pickup." },
  { icon: ScanLine, title: "Verify at campus entry", text: "Guards can scan a bound NFC card or enter its UID to check the student’s portrait and card status." },
];

const questions = [
  { question: "What do guards need to scan an NFC card?", answer: "Tap verification uses compatible Android Chrome over HTTPS and cards that expose a readable NFC serial. Guards can enter the card’s 10-digit UID manually on other devices." },
  { question: "How does a school get started?", answer: "Tell us about your school using the contact form. We’ll follow up about your setup. Once your school is configured, an invited School Admin can set up staff access and publish a card design." },
  { question: "Can our school set its own card fee and design?", answer: "Yes. Each school can have its own fee, registration link, departments, and card design. Students see a card preview before paying." },
  { question: "What happens when a card is lost?", answer: "Students can request a replacement in their portal. An approved replacement revokes the original card, so it will show as revoked if it is presented at the gate." },
];

function ContactHighlight({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <aside className="campus-contact-highlight" aria-labelledby={id}>
      <div>
        <h3 id={id}>{title}</h3>
        <p>{text}</p>
      </div>
      <SchoolContactForm variant="compact" labelledBy={id} />
    </aside>
  );
}

export default function Home() {
  return (
    <Portal marketing>
      <section className="campus-hero" aria-labelledby="home-title">
        <div className="campus-hero-picture">
          <Image src="/campus/hero.webp" alt="Two students walking together on campus"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) calc(100vw - 64px), 1240px" fetchPriority="high" loading="eager" />
        </div>
        <div className="campus-hero-content">
          <p className="campus-kicker"><School size={19} aria-hidden /> Campus identity for schools</p>
          <h1 id="home-title">NFC student IDs<br /><em>for your school.</em></h1>
          <p>Issue student ID cards, verify identities at the gate, and manage the entire card process in one platform.</p>
          <div className="button-row">
            <Link className="button campus-button-lime" href="#contact">Request a school demo</Link>
            <Link className="button campus-button-glass" href="#how-it-works">See how it works</Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="campus-steps campus-section" aria-labelledby="steps-title">
        <div className="campus-section-heading">
          <p className="eyebrow">How it works</p>
          <h2 id="steps-title">From enrollment to campus entry</h2>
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
        <ContactHighlight id="rollout-contact-title" title="Plan your school’s rollout"
          text="Tell us where to reach you and we’ll walk your team through setup, card issuance, and pickup." />
      </section>

      <section id="schools" className="campus-feature campus-feature-inverse campus-feature-with-contact campus-section" aria-labelledby="schools-title">
        <div className="campus-feature-copy">
          <p className="eyebrow"><ShieldCheck size={18} aria-hidden /> Gate verification</p>
          <h2 id="schools-title">Know who’s at the gate.</h2>
          <p>Guards can compare the student’s photo and details and see whether the card is active, awaiting pickup, expired, or revoked. School Admins can review each check in their verification log.</p>
        </div>
        <div className="campus-feature-photo campus-staff-photo">
          <Image src="/campus/staff.webp" alt="Campus staff checking a student ID at a school entrance"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) 50vw, 635px" />
        </div>
        <aside className="gate-demo campus-section" id="gate-demo" aria-labelledby="gate-contact-title">
          <div className="gate-demo-intro">
            <span className="gate-demo-mark"><Send size={25} aria-hidden="true" /></span>
            <h3 id="gate-contact-title">Request a Gate<br />Verification Demo</h3>
            <p>See how our gate verification solution works in a quick, personalized demo.</p>
            <ul>
              <li><Check aria-hidden="true" />Live walkthrough</li>
              <li><Check aria-hidden="true" />Key features &amp; use cases</li>
              <li><Check aria-hidden="true" />Answers to your questions</li>
            </ul>
          </div>
          <div className="gate-demo-panel">
            <SchoolContactForm variant="gate-demo" labelledBy="gate-contact-title" />
          </div>
        </aside>
      </section>

      <section id="students" className="campus-feature campus-section" aria-labelledby="students-title">
        <div className="campus-feature-photo campus-student-photo">
          <Image src="/campus/students.webp" alt="A student working on a laptop in the campus library"
            fill sizes="(max-width: 760px) 100vw, (max-width: 1320px) 50vw, 635px" />
        </div>
        <div className="campus-feature-copy">
          <p className="eyebrow"><BookOpen size={17} aria-hidden /> Student experience</p>
          <h2 id="students-title">Give students their own portal.</h2>
          <ul className="campus-checklist">
            <li><CircleCheck aria-hidden /> Collect applications through your school’s registration link.</li>
            <li><CircleCheck aria-hidden /> Let students preview their ID and track payment and pickup.</li>
            <li><CircleCheck aria-hidden /> Give students a place to request replacement cards.</li>
          </ul>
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

      <section id="contact" className="campus-contact campus-section" aria-labelledby="contact-title">
        <div className="campus-contact-copy">
          <p className="eyebrow">Contact</p>
          <h2 id="contact-title">Bring Campus ID to your school.</h2>
          <p>Request a walkthrough of NFC verification, card issuance, and school setup. We’ll follow up with you by email.</p>
        </div>
        <div className="campus-contact-card">
          <h3 id="main-contact-form-title">Tell us about your school</h3>
          <SchoolContactForm labelledBy="main-contact-form-title" />
        </div>
      </section>
    </Portal>
  );
}
