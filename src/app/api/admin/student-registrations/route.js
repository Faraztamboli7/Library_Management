import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid review request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Invalid review request." }, { status: 400 });
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId ?? "") ||
      !["approved", "rejected"].includes(body.status) ||
      (body.rejectionReason !== undefined && (typeof body.rejectionReason !== "string" || body.rejectionReason.length > 1000))) {
    return Response.json({ error: "Invalid registration decision." }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Sign in as the Owner to review registrations." }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  const isOwner = (userRow?.user_roles ?? []).some((userRole) => userRole.roles?.code === "owner");

  if (userError || !isOwner) {
    return Response.json({ error: "Only the Owner can review registrations." }, { status: 403 });
  }

  const { error: reviewError } = await supabase.rpc("review_student_registration", {
    p_request_id: body.requestId,
    p_status: body.status,
    p_rejection_reason: body.status === "rejected" && typeof body.rejectionReason === "string"
      ? body.rejectionReason.trim()
      : null,
  });

  if (reviewError) {
    console.error("Student registration review failed:", reviewError.message);
    return Response.json({ error: "The registration could not be updated. Refresh and try again." }, { status: 409 });
  }

  return Response.json({ message: `Student registration ${body.status}.` });
}
