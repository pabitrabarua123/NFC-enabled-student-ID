import { SchoolAdminShell } from "@/components/school-admin/shell";
import { StaffInviteForm } from "@/components/school-admin/staff-form";
import { db } from "@/lib/db";
import { requireSchoolAdmin, roleLabels } from "@/lib/school-admin";

export default async function SchoolStaffPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { school } = await requireSchoolAdmin(slug);
  const staff = await db().staffMembership.findMany({
    where: { schoolId: school.id },
    include: { department: { select: { name: true } } },
    orderBy: [{ role: "asc" }, { email: "asc" }],
  });

  return (
    <SchoolAdminShell school={school} section="staff">
      <header className="page-heading admin-heading">
        <p className="eyebrow">School Admin</p><h1>Staff access</h1>
        <p>Invite a Department Admin to a department or a Security Guard to the school.</p>
      </header>
      <div className="workspace-grid admin-staff-grid">
        <section className="panel form-panel">
          <h2>Invite a staff member</h2>
          <StaffInviteForm slug={slug} departments={school.departments} />
        </section>
        <section className="panel admin-table-panel">
          <h2 className="admin-panel-title">School staff</h2>
          <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="School staff">
            <table className="admin-table">
              <thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Access</th></tr></thead>
              <tbody>
                {staff.map((member) => <tr key={member.id}>
                  <td>{member.email}</td>
                  <td>{roleLabels[member.role]}{member.department && <small>{member.department.name}</small>}</td>
                  <td><span className="admin-status">{member.acceptedAt ? "Active" : member.invitedAt ? "Invited" : "Pending"}</span></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </SchoolAdminShell>
  );
}
