import { Building2, CreditCard, Inbox, LayoutDashboard, Replace } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Portal } from "@/components/shell";

const links = [
  { href: "/platform", label: "Overview", icon: LayoutDashboard },
  { href: "/platform/schools", label: "Schools", icon: Building2 },
  { href: "/platform/cards", label: "Cards and printing", icon: CreditCard },
  { href: "/platform/replacements", label: "Replacements", icon: Replace },
  { href: "/platform/inquiries", label: "School inquiries", icon: Inbox },
];

export function PlatformShell({ tab, children }: { tab: string; children: ReactNode }) {
  return (
    <Portal school="Super Admin" signedIn platform>
      <nav className="admin-nav" aria-label="Super Admin navigation">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={href === tab ? "page" : undefined}>
            <Icon size={18} aria-hidden />{label}
          </Link>
        ))}
      </nav>
      {children}
    </Portal>
  );
}
