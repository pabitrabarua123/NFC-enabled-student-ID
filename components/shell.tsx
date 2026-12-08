import { GraduationCap, Radio, ScanLine, ShieldCheck, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutPlatform } from "@/app/platform/actions";
import { signOutStaff } from "@/app/admin/[slug]/actions";
import { signOut } from "@/app/s/[slug]/actions";
import { SiteNavigation } from "@/components/site-navigation";
import { appConfigured, localDemoService } from "@/lib/env";

type PortalAccount = { school?: string; slug?: string; signedIn?: boolean; staff?: boolean; platform?: boolean; marketing?: boolean };

const siteLinks = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#schools", label: "NFC verification" },
  { href: "/#faq", label: "FAQ" },
  { href: "/#contact", label: "Contact" },
] as const;

function Brand() {
  return (
    <Link href="/" className="brand" aria-label="Campus ID home">
      <Image src="/brand/campus-id.webp" alt="Campus ID" width={174} height={35} unoptimized />
    </Link>
  );
}

export function Header({ school, slug, signedIn, staff, platform, marketing }: PortalAccount) {
  return (
    <header className="topbar">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className={marketing ? "campus-width topbar-inner topbar-public" : "site-width topbar-inner"}>
        <Brand />
        {marketing && <SiteNavigation links={siteLinks} />}
        {school && <span className="topbar-school">{school}</span>}
        {signedIn && platform ? (
          <form action={signOutPlatform} className="topbar-action">
            <button className="button button-small button-outline" type="submit">Sign out</button>
          </form>
        ) : signedIn && slug ? (
          <form action={(staff ? signOutStaff : signOut).bind(null, slug)} className="topbar-action">
            <button className="button button-small button-outline" type="submit">Sign out</button>
          </form>
        ) : appConfigured() && (
          <Link href={platform ? "/platform/signin" : slug ? `/${staff ? "admin" : "s"}/${slug}/signin` : "/portals?mode=signin"} className="button button-small button-outline topbar-action">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

function SiteFooter({ slug, signedIn, staff, platform, marketing }: PortalAccount) {
  const student = slug ? `/s/${slug}` : null;
  const sections = [
    { title: "Explore", links: [siteLinks[0], siteLinks[2], siteLinks[3]] },
    { title: "Students", links: [
      { href: student ? `${student}/signup` : "/portals", label: "Apply for an ID" },
      { href: student ? `${student}/${signedIn && !staff ? "status" : "signin"}` : "/portals?mode=signin",
        label: signedIn && !staff && !platform ? "Card status" : "Student sign-in" },
    ] },
    { title: "School staff", links: [
      { href: "/#schools", label: "School tools" },
      { href: slug ? `/admin/${slug}/signin` : "/portals?mode=staff", label: "Staff sign-in" },
      ...(platform ? [{ href: "/platform", label: "Super Admin" }] : []),
    ] },
  ];

  return (
    <footer className="site-footer">
      <div className={marketing ? "campus-width" : "site-width"}>
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <Brand />
            <p>NFC student IDs and campus entry verification for schools.</p>
          </div>
          {sections.map(({ title, links }) => (
            <nav key={title} aria-label={`Footer ${title.toLowerCase()}`}>
              <h2>{title}</h2>
              <ul>{links.map(({ href, label }) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
      </div>
    </footer>
  );
}

export function Portal({ school, slug, signedIn, staff, platform, marketing, children }: PortalAccount & { children: ReactNode }) {
  const demo = localDemoService();
  return (
    <>
      <Header school={school} slug={slug} signedIn={signedIn} staff={staff} platform={platform} marketing={marketing} />
      {demo && (
        <div className="demo-banner">
          <div className="site-width">
            <span><strong>Local demo</strong> · Use sample information. Email and payment are simulated.</span>
            <span className="demo-links">
              <a href={new URL("/inbox", demo).href} target="_blank" rel="noreferrer">Open demo inbox</a>
              {!staff && !platform && <Link href="/admin/demo-academy/signin">School Admin</Link>}
              {!platform && <Link href="/platform/signin">Super Admin</Link>}
            </span>
          </div>
        </div>
      )}
      <main id="main-content" className={marketing ? "campus-width campus-main" : "site-width portal"}>{children}</main>
      <SiteFooter slug={slug} signedIn={signedIn} staff={staff} platform={platform} marketing={marketing} />
    </>
  );
}

export function BrandCard({ name = "Sample Academy" }: { name?: string }) {
  return (
    <div className="brand-card" aria-hidden="true">
      <div className="brand-card-header">
        <div><GraduationCap size={24} /><span>{name}</span></div>
        <Radio size={24} />
      </div>
      <div className="brand-card-body">
        <div className="sample-photo"><UserRound size={40} strokeWidth={1.15} /></div>
        <div className="brand-card-info">
          <span className="sample-identity">STUDENT IDENTIFICATION</span>
          <strong>Sam Rivera</strong>
          <span>STU-2026-01452</span>
        </div>
      </div>
      <div className="brand-card-footer"><span>STUDENT SERVICES</span><ScanLine size={15} /></div>
    </div>
  );
}

export function LandingArt({ school }: { school?: string }) {
  return (
    <div className="landing-art">
      <div className="art-card-wrap"><BrandCard name={school} /></div>
      <div className="art-caption"><ShieldCheck size={17} aria-hidden /> Example student ID</div>
    </div>
  );
}
