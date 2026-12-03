import { z } from "zod";
import { db } from "@/lib/db";
import { findAdminStudent, schoolAdminAccess } from "@/lib/school-admin";
import { printReadyWhere, readyForPrintingCsv } from "@/lib/school-print";
import { readAsset } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; asset: string }> }) {
  const { slug, asset } = await params;
  const access = await schoolAdminAccess(slug);
  if (!access) return new Response(null, { status: 404 });

  const { school } = access;
  const headers: Record<string, string> = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (asset === "print-list") {
    headers["Content-Type"] = "text/csv; charset=utf-8";
    headers["Content-Disposition"] = `attachment; filename="${school.slug}-print-ready.csv"`;
    return new Response(await readyForPrintingCsv(school.id), { headers });
  }

  const id = new URL(request.url).searchParams.get("id");
  let key: string | null | undefined;
  headers["Content-Type"] = "image/png";

  if (asset === "artwork") {
    key = school.templates[0]?.artworkKey;
  } else if (id && (asset === "student-photo" || asset === "student-signature")) {
    const student = await findAdminStudent(school.id, id);
    key = asset === "student-photo" ? student?.photoKey : student?.signatureKey;
    if (asset === "student-photo") headers["Content-Type"] = "image/jpeg";
  } else if (asset === "print-card" && z.uuid().safeParse(id).success && id) {
    const issue = await db().cardIssue.findFirst({
      where: { id, ...printReadyWhere(school.id) },
      select: { printKey: true, student: { select: { registrationNumber: true } } },
    });
    if (issue) {
      key = issue.printKey;
      const name = issue.student.registrationNumber.replace(/[^a-z0-9-]/gi, "_");
      headers["Content-Disposition"] = `attachment; filename="card-${name}.png"`;
    }
  }

  if (!key) return new Response(null, { status: 404, headers });
  try {
    return new Response(new Uint8Array(await readAsset(key)), { headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
