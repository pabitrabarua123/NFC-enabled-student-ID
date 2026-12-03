import { currentStudent } from "@/lib/auth";
import { renderStoredCard } from "@/lib/card-assets";
import { appConfigured } from "@/lib/env";
import { readAsset } from "@/lib/storage";
import { findSchool, findStudent } from "@/lib/student";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!appConfigured()) return new Response(null, { status: 503 });
  const user = await currentStudent();
  if (!user) return new Response(null, { status: 401 });
  const school = await findSchool((await params).slug);
  if (!school) return new Response(null, { status: 404 });
  const student = await findStudent(school.id, user.id);
  if (!student) return new Response(null, { status: 404 });

  const query = new URL(request.url).searchParams;
  const asset = query.get("kind");
  const key = asset === "photo" ? student.photoKey : asset === "signature" ? student.signatureKey : null;
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Type": asset === "photo" ? "image/jpeg" : "image/png",
    "X-Content-Type-Options": "nosniff",
  };

  try {
    if (key) return new Response(new Uint8Array(await readAsset(key)), { headers });
    if (asset !== "card" || !student.photoKey || !student.signatureKey) return new Response(null, { status: 404 });
    const issue = student.issues[0];
    if (issue?.printKey) return new Response(new Uint8Array(await readAsset(issue.printKey)), { headers });
    const template = student.template ?? school.templates[0];
    if (!template) return new Response(null, { status: 404 });
    if (query.get("template") && query.get("template") !== template.id) return new Response(null, { status: 409 });
    if (query.get("revision") && query.get("revision") !== String(student.revision)) return new Response(null, { status: 409 });

    const png = await renderStoredCard({
      fullName: student.fullName,
      registrationNumber: student.registrationNumber,
      department: student.department.name,
      school: school.name,
      photoKey: student.photoKey,
      signatureKey: student.signatureKey,
    }, template);
    return new Response(new Uint8Array(png), { headers });
  } catch {
    console.error("Student ID asset could not be loaded");
    return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
