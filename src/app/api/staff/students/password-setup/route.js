import { createServerSupabase } from "@/lib/supabase/server";
import { sendStudentPasswordSetup } from "@/lib/auth/password-setup";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid student request." }, { status: 400 });
  }

  const studentId = body?.studentId;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId ?? "")) {
    return Response.json({ error: "Invalid student account." }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Sign in as branch staff to send the login setup email." }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (userError || !userRow || !(userRow.user_roles ?? []).some((role) => role.roles?.code === "staff")) {
    return Response.json({ error: "Only branch staff can send this login setup email." }, { status: 403 });
  }

  const { data: staff, error: staffError } = await supabase
    .from("staff")
    .select("staff_branch_assignments(branch_id, is_active, assigned_to)")
    .eq("user_id", userRow.id)
    .eq("employment_status", "active")
    .is("deleted_at", null)
    .maybeSingle();
  if (staffError || !staff) {
    return Response.json({ error: "Could not verify your active branch assignments." }, { status: 403 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const branchIds = (staff.staff_branch_assignments ?? [])
    .filter((assignment) => assignment.is_active && (!assignment.assigned_to || assignment.assigned_to >= today))
    .map((assignment) => assignment.branch_id);
  if (branchIds.length === 0) {
    return Response.json({ error: "You do not have an active branch assignment." }, { status: 403 });
  }

  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, branch_id")
    .eq("id", studentId)
    .eq("status", "approved")
    .is("deleted_at", null)
    .maybeSingle();
  if (studentError || !student || !branchIds.includes(student.branch_id)) {
    return Response.json({ error: "This approved student is not assigned to one of your branches." }, { status: 404 });
  }

  const redirectTo = new URL("/set-password", process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).toString();
  const result = await sendStudentPasswordSetup(studentId, redirectTo);
  if (result.error) {
    return Response.json({ error: result.error }, { status: 409 });
  }

  return Response.json({ message: result.message });
}
