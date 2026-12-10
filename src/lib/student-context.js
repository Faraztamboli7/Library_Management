import { createClient } from "@/lib/supabase/client";

export async function getStudentContext() {
  const supabase = createClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const authUid = sessionData.session?.user?.id;
  if (!authUid) return null;

  const { data: userRow } = await supabase
    .from("users")
    .select("id, full_name, email, phone, avatar_url")
    .eq("auth_user_id", authUid)
    .maybeSingle();

  if (!userRow) return null;

  const { data: studentRow } = await supabase
    .from("students")
    .select("*, branches(id, code, name, city), batches(id, name)")
    .eq("user_id", userRow.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!studentRow) return null;

  return {
    userId: userRow.id,
    studentId: studentRow.id,
    branchId: studentRow.branch_id,
    fullName: userRow.full_name,
    email: userRow.email,
    phone: userRow.phone,
    avatarUrl: userRow.avatar_url,
    enrollmentNo: studentRow.enrollment_no,
    targetExam: studentRow.target_exam,
    status: studentRow.status,
    branch: studentRow.branches,
    batch: studentRow.batches,
    student: studentRow,
  };
}
