import { snapshotSchema } from "@/lib/card";
import { db } from "@/lib/db";

export function printReadyWhere(schoolId: string) {
  return { status: "PAID" as const, printKey: { not: null }, student: { schoolId, status: "PAID" as const } };
}

export function csvCell(value: string) {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function readyForPrintingCsv(schoolId: string) {
  const issues = await db().cardIssue.findMany({
    where: printReadyWhere(schoolId),
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { snapshot: true, template: { select: { version: true } } },
  });
  const rows = issues.map((issue) => {
    const card = snapshotSchema.parse(issue.snapshot);
    return [card.registrationNumber, card.fullName, card.department, String(issue.template.version)].map(csvCell).join(",");
  });
  return ["Registration number,Student name,Department,Template version", ...rows].join("\r\n") + "\r\n";
}
