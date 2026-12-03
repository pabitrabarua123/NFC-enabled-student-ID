import { GraduationCap, Radio, ScanLine, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutPlatform } from "@/app/platform/actions";
import { signOutStaff } from "@/app/admin/[slug]/actions";
import { signOut } from "@/app/s/[slug]/actions";
import { appConfigured, localDemoService } from "@/lib/env";

type PortalAccount = { school?: string; slug?: string; signedIn?: boolean; staff?: boolean; platform?: boolean };

export function Header({ school, slug, signedIn, staff, platform }: PortalAccount) {
  return (
    <header className="topbar">
      <div className="site-width topbar-inner">
        <Link href="/" className="brand">
          <span className="brand-icon"><ScanLine size={20} strokeWidth={2.3} aria-hidden /></span>
          <span>Campus<span className="brand-id"> ID</span></span>
        </Link>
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
          <Link href={platform ? "/platform/signin" : slug ? `/${staff ? "admin" : "s"}/${slug}/signin` : "/s/demo-academy/signin"} className="button button-small button-outline topbar-action">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}

export function Portal({ school, slug, signedIn, staff, platform, children }: PortalAccount & { children: ReactNode }) {
  const demo = localDemoService();
  return (
    <>
      <Header school={school} slug={slug} signedIn={signedIn} staff={staff} platform={platform} />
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
      <main id="main-content" className="site-width portal">{children}</main>
      <footer className="site-width footer">
        <span>Campus ID</span>
        <span>Student Services</span>
      </footer>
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
