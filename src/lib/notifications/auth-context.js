import "server-only";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceAdmin } from "./service";

export async function getNotificationAuthContext() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return null;

  const admin = createServiceAdmin(supabase);
  if (!admin) return null;

  const { data: userRow } = await admin
    .from("users")
    .select("id, full_name, email, user_roles!user_roles_user_id_fkey(roles(code))")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!userRow) return null;

  const roles = (userRow.user_roles ?? []).map((ur) => ur.roles?.code).filter(Boolean);
  const role = roles.includes("owner")
    ? "owner"
    : roles.includes("staff")
    ? "staff"
    : roles.includes("student")
    ? "student"
    : user.app_metadata?.role || null;

  if (!role) return null;

  let branchIds = [];
  if (role === "staff") {
    const { data: staffRows } = await admin
      .from("staff")
      .select("branch_id")
      .eq("user_id", userRow.id)
      .is("deleted_at", null);
    branchIds = (staffRows ?? []).map((s) => s.branch_id).filter(Boolean);
  } else if (role === "student") {
    const { data: stuRow } = await admin
      .from("students")
      .select("branch_id")
      .eq("user_id", userRow.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (stuRow?.branch_id) branchIds = [stuRow.branch_id];
  }

  return {
    admin,
    userId: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role,
    branchIds,
  };
}
