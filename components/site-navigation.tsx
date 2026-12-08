"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";

type MenuLink = { href: string; label: string };

export function SiteNavigation({ links }: { links: readonly MenuLink[] }) {
  const items = links.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>);

  return (
    <>
      <nav className="site-navigation" aria-label="Main navigation">{items}</nav>
      <details className="mobile-navigation" onKeyDown={(event) => {
        const menu = event.currentTarget;
        if (event.key === "Escape" && menu.open) {
          menu.open = false;
          menu.querySelector("summary")?.focus();
        }
      }}>
        <summary aria-label="Menu">
          <Menu className="menu-open-icon" size={23} aria-hidden />
          <X className="menu-close-icon" size={23} aria-hidden />
        </summary>
        <nav aria-label="Mobile navigation" onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) {
            event.currentTarget.closest("details")?.removeAttribute("open");
          }
        }}>
          {items}
        </nav>
      </details>
    </>
  );
}
