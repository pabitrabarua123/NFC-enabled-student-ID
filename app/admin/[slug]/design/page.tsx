import { CardDesignForm } from "@/components/school-admin/design-form";
import { SchoolAdminShell } from "@/components/school-admin/shell";
import { demoLayout, layoutSchema } from "@/lib/card-layout";
import { requireSchoolAdmin } from "@/lib/school-admin";

export default async function SchoolDesignPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ published?: string }>;
}) {
  const { slug } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const template = school.templates[0];
  const layout = layoutSchema.safeParse(template?.layout);

  return (
    <SchoolAdminShell school={school} section="design">
      <header className="page-heading admin-heading">
        <p className="eyebrow">School Admin</p><h1>Card design</h1>
        <p>{template ? `Published version ${template.version}` : "No design has been published"} · New applications use the latest published design.</p>
      </header>
      {(await searchParams).published === "1" && <p className="notice admin-notice" role="status">Card design published. Previously confirmed applications retain their original design.</p>}
      <CardDesignForm key={template?.id ?? "new"} slug={slug} templateId={template?.id ?? ""} initial={layout.success ? layout.data : demoLayout}
        artworkUrl={template?.artworkKey ? `/api/admin/${slug}/artwork?version=${template.version}` : undefined} />
    </SchoolAdminShell>
  );
}
