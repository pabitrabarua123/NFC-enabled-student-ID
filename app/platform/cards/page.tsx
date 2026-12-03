import { ChevronDown, Download } from "lucide-react";
import Link from "next/link";
import { PlatformShell } from "@/components/platform/shell";
import { Pager, readPage } from "@/components/school-admin/shell";
import type { CardStatus } from "@/generated/prisma/enums";
import { snapshotSchema } from "@/lib/card";
import { cardStatusLabel, cardStatusLabels, utcToday } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { cardOrder, platformCardSearch, platformPrintReady, PRINT_BATCH_SIZE } from "@/lib/platform-print";

export default async function PlatformCards({ searchParams }: {
  searchParams: Promise<{ school?: string; status?: string; page?: string; q?: string }>;
}) {
  await requirePlatformAdmin();
  const query = await searchParams;
  const schools = await db().school.findMany({ select: { slug: true, name: true }, orderBy: { name: "asc" } });
  const school = schools.find((row) => row.slug === query.school)?.slug;
  const status = typeof query.status === "string" && (query.status === "all" || query.status === "expired" || Object.hasOwn(cardStatusLabels, query.status))
    ? query.status : "ready";
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const scope = status === "ready" ? platformPrintReady(school) : {
    ...(school && { student: { school: { slug: school } } }),
    ...(status === "expired" && { status: { not: "REVOKED" as const }, expiresOn: { lt: utcToday() } }),
    ...(Object.hasOwn(cardStatusLabels, status) && {
      status: status as CardStatus,
      ...(status !== "REVOKED" && { AND: [{ OR: [{ expiresOn: null }, { expiresOn: { gte: utcToday() } }] }] }),
    }),
  };
  const where = { ...scope, ...platformCardSearch(term) };
  const total = await db().cardIssue.count({ where });
  const page = Math.min(readPage(query.page), Math.max(1, Math.ceil(total / PRINT_BATCH_SIZE)));
  const issues = await db().cardIssue.findMany({
    where, orderBy: cardOrder, skip: (page - 1) * PRINT_BATCH_SIZE, take: PRINT_BATCH_SIZE,
    include: { student: { select: { school: { select: { name: true } } } } },
  });
  const filter = new URLSearchParams(school ? { school } : {});
  const batch = new URLSearchParams(filter);
  batch.set("page", String(page));
  const navigation = new URLSearchParams(filter);
  navigation.set("status", status);
  if (term) {
    batch.set("q", term);
    navigation.set("q", term);
  }

  return (
    <PlatformShell tab="/platform/cards">
      <header className="page-heading admin-heading"><p className="eyebrow">Super Admin</p><h1>Cards and printing</h1><p>Download ready artwork and track issued cards through pickup.</p></header>
      <section className="panel admin-table-panel">
        <div className="admin-toolbar">
          <form action="/platform/cards" className="platform-filters">
            <label className="field"><span>Student, registration number, or UID</span>
              <input type="search" name="q" maxLength={100} defaultValue={term} />
            </label>
            <div className="field"><label htmlFor="print-school">School</label><span className="select-wrap">
              <select id="print-school" name="school" defaultValue={school ?? ""}>
                <option value="">All schools</option>
                {schools.map((row) => <option key={row.slug} value={row.slug}>{row.name}</option>)}
              </select><ChevronDown size={17} aria-hidden />
            </span></div>
            <div className="field"><label htmlFor="print-status">Card status</label><span className="select-wrap">
              <select id="print-status" name="status" defaultValue={status}>
                <option value="ready">Ready to print</option><option value="all">All card issues</option>
                <option value="expired">Expired</option>
                {Object.entries(cardStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select><ChevronDown size={17} aria-hidden />
            </span></div>
            <button className="button button-outline" type="submit">Apply filters</button>
          </form>
          <div className="platform-export-actions">
            {status === "ready" && issues.length > 0 && <a href={`/api/platform/print-batch?${batch}`} className="button button-small button-primary"><Download size={17} aria-hidden />Download batch ZIP</a>}
            <a href={`/api/platform/manifest?${filter}`} className="button button-small button-outline">Export card manifest</a>
          </div>
        </div>
        {issues.length ? <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Card dashboard">
          <table className="admin-table">
            <thead><tr><th scope="col">Student</th><th scope="col">School</th><th scope="col">Registration</th><th scope="col">Status</th><th scope="col">UID</th></tr></thead>
            <tbody>{issues.map((issue) => {
              const card = snapshotSchema.parse(issue.snapshot);
              return <tr key={issue.id}>
                <td><Link className="admin-name" href={`/platform/cards/${issue.id}`}>{card.fullName}</Link></td>
                <td>{issue.student.school.name}</td><td>{card.registrationNumber}</td>
                <td><span className="admin-status">{issue.status === "PAID" && issue.printKey ? "Ready to print" : cardStatusLabel(issue)}</span></td>
                <td>{issue.uid ?? "—"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="admin-empty">No cards match the selected filters.</p>}
        <Pager href={`/platform/cards?${navigation}`} page={page} total={total} size={PRINT_BATCH_SIZE} />
      </section>
    </PlatformShell>
  );
}
