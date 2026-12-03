import { redirect } from "next/navigation";
import { Progress } from "@/components/progress";
import { RegistrationForm } from "@/components/registration-form";
import { Portal } from "@/components/shell";
import { appConfigured } from "@/lib/env";
import { authorizedSchool, findStudent } from "@/lib/student";

export default async function RegisterPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  if (!appConfigured()) return null;
  const { slug } = await params;
  const { school, user } = await authorizedSchool(slug);
  const student = await findStudent(school.id, user.id);
  if (student && student.status !== "REGISTERED") redirect(`/s/${slug}/status`);
  const url = `/api/student/${slug}/asset`;
  const revision = student?.revision ?? -1;

  return (
    <Portal school={school.name} slug={slug} signedIn>
      <Progress current={0} />
      <div className="page-heading">
        <h1>Your student ID application</h1>
        <p>Complete your details and add the images for your card.</p>
      </div>
      <RegistrationForm key={revision} slug={slug} departments={school.departments} saved={(await searchParams).saved === "1"} draft={{
        revision,
        fullName: student?.fullName ?? "",
        registrationNumber: student?.registrationNumber ?? "",
        departmentId: student?.departmentId ?? "",
        photoUrl: student?.photoKey ? `${url}?kind=photo&revision=${revision}` : undefined,
        signatureUrl: student?.signatureKey ? `${url}?kind=signature&revision=${revision}` : undefined,
      }} />
    </Portal>
  );
}
