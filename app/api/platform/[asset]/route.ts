import { z } from "zod";
import { snapshotSchema } from "@/lib/card";
import { db } from "@/lib/db";
import { platformAccess } from "@/lib/platform-admin";
import { platformManifest, platformPrintBatch } from "@/lib/platform-print";
import { readAsset } from "@/lib/storage";
import { schoolSlug } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ asset: string }> }) {
  if (!(await platformAccess())) return new Response(null, { status: 404 });
  const { asset } = await params;
  const query = new URL(request.url).searchParams;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

  const file = (body: BodyInit, type: string, name: string) => new Response(body, {
    headers: { ...headers, "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` },
  });

  try {
    if (asset === "manifest" || asset === "print-batch") {
      const filter = query.get("school");
      if (filter && !schoolSlug.safeParse(filter).success) return new Response(null, { status: 400, headers });
      const school = filter || undefined;
      if (asset === "manifest") {
        return file(await platformManifest(school), "text/csv; charset=utf-8", `${school ?? "platform"}-card-manifest.csv`);
      }
      const page = z.coerce.number().int().min(1).max(100_000).safeParse(query.get("page") ?? "1");
      if (!page.success) return new Response(null, { status: 400, headers });
      const term = query.get("q")?.trim().slice(0, 100);
      const batch = await platformPrintBatch(school, page.data, term);
      return batch ? file(batch, "application/zip", `${school ?? "platform"}-print-${page.data}.zip`) : new Response(null, { status: 404, headers });
    }

    const id = z.uuid().safeParse(query.get("id"));
    if (!id.success || (asset !== "card" && asset !== "portrait")) return new Response(null, { status: 404, headers });
    const issue = await db().cardIssue.findUnique({ where: { id: id.data }, select: { printKey: true, snapshot: true } });
    if (!issue) return new Response(null, { status: 404, headers });
    const card = snapshotSchema.parse(issue.snapshot);
    const key = asset === "card" ? issue.printKey : card.photoKey;
    if (!key) return new Response(null, { status: 404, headers });
    const name = card.registrationNumber.replace(/[^a-z0-9-]/gi, "_");
    const bytes = new Uint8Array(await readAsset(key));
    return asset === "card" ? file(bytes, "image/png", `card-${name}.png`) : file(bytes, "image/jpeg", `portrait-${name}.jpg`);
  } catch {
    console.error("Super Admin card export failed");
    return new Response("The export is unavailable. Refresh the card list and try again.", { status: 502, headers });
  }
}
