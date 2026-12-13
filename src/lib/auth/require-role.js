import "server-only";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

const ROLE_HOME = {
  owner: "/admin",
  staff: "/staff",
  student: "/student",
};

export async function requireRole(requiredRole) {
  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (userError || !userRow) {
    redirect("/login");
  }

  const roles = (userRow.user_roles ?? [])
    .map((userRole) => userRole.roles?.code)
    .filter(Boolean);

  if (!roles.includes(requiredRole)) {
    const assignedHome = roles.map((role) => ROLE_HOME[role]).find(Boolean);
    redirect(assignedHome ?? "/login");
  }

  if (requiredRole === "student") {
    const { data: student, error: studentError } = await supabase
      .from("students")
      .select("status")
      .eq("user_id", userRow.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (studentError || student?.status !== "approved") {
      const access = student?.status === "rejected"
        ? "rejected"
        : student?.status === "pending"
          ? "pending"
          : "inactive";
      redirect(`/login?access=${access}`);
    }
  }

  return { supabase, user, userRow };
}
