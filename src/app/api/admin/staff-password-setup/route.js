import { createServerSupabase } from "@/lib/supabase/server";
import { setStaffPassword } from "@/lib/auth/password-setup";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid staff login request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.staffId ?? "")) {
    return Response.json({ error: "Invalid staff account." }, { status: 400 });
  }
  if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 72) {
    return Response.json({ error: "Password must be between 8 and 72 characters." }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Sign in as the Owner to manage staff login." }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  const isOwner = (userRow?.user_roles ?? []).some((userRole) => userRole.roles?.code === "owner");

  if (userError || !isOwner) {
    return Response.json({ error: "Only the Owner can set staff passwords." }, { status: 403 });
  }

  const result = await setStaffPassword(body.staffId, body.password);
  if (result.error) {
    return Response.json({ error: result.error }, { status: 409 });
  }

  return Response.json({ message: result.message });
}
