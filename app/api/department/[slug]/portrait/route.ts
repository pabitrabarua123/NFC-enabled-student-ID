import { z } from "zod";
import { departmentAccess, findDepartmentCard } from "@/lib/department-activation";
import { readAsset } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const { slug } = await params;
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return new Response(null, { status: 404, headers });
  const access = await departmentAccess(slug);
  if (!access?.scope) return new Response(null, { status: 404, headers });
  const issue = await findDepartmentCard(access.scope, { id: id.data });
  if (!issue) return new Response(null, { status: 404, headers });
  try {
    const bytes = new Uint8Array(await readAsset(issue.snapshot.photoKey));
    return new Response(bytes, { headers: { ...headers, "Content-Type": "image/jpeg" } });
  } catch {
    console.error("Department card portrait could not be retrieved");
    return new Response(null, { status: 502, headers });
  }
}
