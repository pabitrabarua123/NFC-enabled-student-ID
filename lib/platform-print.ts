import { strToU8, zipSync } from "fflate";
import type { Prisma } from "@/generated/prisma/client";
import { snapshotSchema } from "@/lib/card";
import { cardStatusLabel } from "@/lib/card-issuance";
import { db } from "@/lib/db";
import { csvCell } from "@/lib/school-print";
import { readAsset } from "@/lib/storage";

export const PRINT_BATCH_SIZE = 20;
export const cardOrder = [{ createdAt: "asc" }, { id: "asc" }] satisfies Prisma.CardIssueOrderByWithRelationInput[];

export function platformPrintReady(school?: string): Prisma.CardIssueWhereInput {
  return { status: "PAID", printKey: { not: null }, student: { status: "PAID", ...(school && { school: { slug: school } }) } };
}

export function platformCardSearch(term?: string): Prisma.CardIssueWhereInput {
  if (!term) return {};
  return { OR: [
    { uid: { contains: term } },
    { student: { fullName: { contains: term, mode: "insensitive" } } },
    { student: { registrationNumber: { contains: term, mode: "insensitive" } } },
  ] };
}

const manifestInclude = {
  student: { select: { school: { select: { slug: true, name: true } } } },
  template: { select: { version: true } },
} satisfies Prisma.CardIssueInclude;

type ManifestItem = Prisma.CardIssueGetPayload<{ include: typeof manifestInclude }>;

function fileNames(row: ManifestItem, registrationNumber: string) {
  const name = registrationNumber.replace(/[^a-z0-9-]/gi, "_");
  const folder = `${row.student.school.slug}/${name}-${row.id}`;
  return { card: `cards/${folder}.png`, portrait: `portraits/${folder}.jpg` };
}

function manifest(rows: ManifestItem[], batch = false) {
  const columns = ["School", "School slug", "Student name", "Registration number", "Department", "Card status", "UID", "Expiry date", "Template version"];
  if (batch) columns.push("Card file", "Portrait file");
  const records = rows.map((row) => {
    const card = snapshotSchema.parse(row.snapshot);
    const fields = [
      row.student.school.name, row.student.school.slug, card.fullName, card.registrationNumber,
      card.department, cardStatusLabel(row), row.uid ?? "", row.expiresOn?.toISOString().slice(0, 10) ?? "", String(row.template.version),
    ];
    if (batch) {
      const files = fileNames(row, card.registrationNumber);
      fields.push(files.card, files.portrait);
    }
    return fields.map(csvCell).join(",");
  });
  return [columns.join(","), ...records].join("\r\n") + "\r\n";
}

export async function platformManifest(school?: string) {
  const rows = await db().cardIssue.findMany({
    where: { ...(school && { student: { school: { slug: school } } }) },
    orderBy: cardOrder,
    include: manifestInclude,
  });
  return manifest(rows);
}

export async function platformPrintBatch(school: string | undefined, page: number, term?: string) {
  const rows = await db().cardIssue.findMany({
    where: { ...platformPrintReady(school), ...platformCardSearch(term) }, orderBy: cardOrder,
    take: PRINT_BATCH_SIZE, skip: (page - 1) * PRINT_BATCH_SIZE, include: manifestInclude,
  });
  if (!rows.length) return null;

  const files: Record<string, Uint8Array> = { "manifest.csv": strToU8(manifest(rows, true)) };
  for (const row of rows) {
    const card = snapshotSchema.parse(row.snapshot);
    const names = fileNames(row, card.registrationNumber);
    if (!row.printKey) throw new Error("Card is unavailable for printing");
    const [image, portrait] = await Promise.all([readAsset(row.printKey), readAsset(card.photoKey)]);
    files[names.card] = image;
    files[names.portrait] = portrait;
  }
  return new Uint8Array(zipSync(files, { level: 0 }));
}
