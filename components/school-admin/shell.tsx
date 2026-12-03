import { BadgeCheck, Images, ListChecks, Printer, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Portal } from "@/components/shell";

const sections = [
  { path: "", label: "Students", icon: UsersRound },
  { path: "design", label: "Card design", icon: Images },
  { path: "staff", label: "Staff", icon: BadgeCheck },
  { path: "print", label: "Print queue", icon: Printer },
  { path: "verifications", label: "Verification log", icon: ListChecks },
] as const;

export function SchoolAdminShell({ school, section, children }: {
  school: { slug: string; name: string };
  section: (typeof sections)[number]["path"];
  children: ReactNode;
}) {
  const base = `/admin/${school.slug}`;
  return (
    <Portal school={school.name} slug={school.slug} signedIn staff>
      <nav className="admin-nav" aria-label="School Admin">
        {sections.map(({ path, label, icon: Icon }) => (
          <Link key={path} href={path ? `${base}/${path}` : base} aria-current={path === section ? "page" : undefined}>
            <Icon size={18} aria-hidden />{label}
          </Link>
        ))}
      </nav>
      {children}
    </Portal>
  );
}

export function Pager({ href, page, total, size }: { href: string; page: number; total: number; size: number }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages < 2) return null;
  const pageUrl = (number: number) => `${href}${href.includes("?") ? "&" : "?"}page=${number}`;
  return (
    <nav aria-label="Pagination" className="admin-pager">
      {page > 1 ? <Link className="button button-small button-outline" href={pageUrl(page - 1)}>Previous</Link> : <span />}
      <span>Page {page} of {pages}</span>
      {page < pages ? <Link className="button button-small button-outline" href={pageUrl(page + 1)}>Next</Link> : <span />}
    </nav>
  );
}

export function readPage(value: string | string[] | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
