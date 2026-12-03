import { z } from "zod";
import { guardAccess, guardPortraitKey } from "@/lib/guard-verification";
import { readAsset } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("check"));
  if (!id.success) return new Response(null, { status: 404, headers });
  const access = await guardAccess((await params).slug);
  if (!access?.scope) return new Response(null, { status: 404, headers });
  const key = await guardPortraitKey(access.scope, id.data);
  if (!key) return new Response(null, { status: 404, headers });

  try {
    return new Response(new Uint8Array(await readAsset(key)), { headers: { ...headers, "Content-Type": "image/jpeg" } });
  } catch {
    console.error("Verification portrait could not be retrieved");
    return new Response(null, { status: 502, headers });
  }
}
