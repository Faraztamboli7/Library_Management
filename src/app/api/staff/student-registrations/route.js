import { createServerSupabase } from "@/lib/supabase/server";
import { sendStudentPasswordSetup } from "@/lib/auth/password-setup";
import { dispatchNotificationEvent } from "@/lib/notifications/service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAssignedBranchIds(userRow) {
  const staffRows = Array.isArray(userRow?.staff) ? userRow.staff : userRow?.staff ? [userRow.staff] : [];
  const today = new Date().toISOString().slice(0, 10);
  const ids = new Set();

  for (const staff of staffRows) {
    if (!staff || staff.deleted_at) continue;
    for (const assignment of staff.staff_branch_assignments ?? []) {
      if (
        assignment?.is_active &&
        assignment.branch_id &&
        (!assignment.assigned_to || assignment.assigned_to >= today)
      ) {
        ids.add(assignment.branch_id);
      }
    }
  }
  return Array.from(ids);
}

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

  const isInvite = body.status === "invite";
  const id = isInvite ? body.studentId : body.requestId;
  if (
    !UUID_REGEX.test(id ?? "") ||
    (!isInvite && !["approved", "rejected"].includes(body.status)) ||
    (body.rejectionReason !== undefined &&
      (typeof body.rejectionReason !== "string" || body.rejectionReason.length > 1000))
  ) {
    return Response.json({ error: "Invalid registration decision." }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Sign in as a branch Librarian to review registrations." }, { status: 401 });
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .select(
      "id, is_active, deleted_at, user_roles!user_roles_user_id_fkey(roles(code)), staff(id, deleted_at, staff_branch_assignments(branch_id, is_active, assigned_to))"
    )
    .eq("auth_user_id", user.id)
    .maybeSingle();

  const isStaff = (userRow?.user_roles ?? []).some((userRole) => userRole.roles?.code === "staff");
  const assignedBranchIds = getAssignedBranchIds(userRow);

  if (userError || !userRow || !userRow.is_active || userRow.deleted_at || !isStaff || assignedBranchIds.length === 0) {
    return Response.json({ error: "Only an active branch Librarian can review registrations." }, { status: 403 });
  }

  const redirectTo = new URL("/set-password", process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).toString();

  if (isInvite) {
    const { data: studentRow, error: studentError } = await supabase
      .from("students")
      .select("id, branch_id")
      .eq("id", body.studentId)
      .is("deleted_at", null)
      .maybeSingle();

    if (studentError || !studentRow) {
      return Response.json({ error: "Student record not found." }, { status: 404 });
    }
    if (!assignedBranchIds.includes(studentRow.branch_id)) {
      return Response.json({ error: "You can only manage students in your assigned branch." }, { status: 403 });
    }

    const result = await sendStudentPasswordSetup(body.studentId, redirectTo, { resend: true });
    if (result.error) {
      return Response.json({ error: result.error }, { status: 409 });
    }
    return Response.json({ message: result.message });
  }

  const { data: registration, error: registrationError } = await supabase
    .from("student_registration_requests")
    .select("student_id, branch_id, students(user_id, users(full_name))")
    .eq("id", body.requestId)
    .maybeSingle();

  if (registrationError || !registration) {
    return Response.json({ error: "The registration request could not be found." }, { status: 404 });
  }

  if (!assignedBranchIds.includes(registration.branch_id)) {
    return Response.json({ error: "You can only review registrations for your assigned branch." }, { status: 403 });
  }

  const studentId = registration.student_id;
  const regBranchId = registration.branch_id ?? null;
  const studentUserId = registration.students?.user_id ?? null;
  const studentName = registration.students?.users?.full_name ?? "Student";

  const { error: reviewError } = await supabase.rpc("review_student_registration", {
    p_request_id: body.requestId,
    p_status: body.status,
    p_rejection_reason:
      body.status === "rejected" && typeof body.rejectionReason === "string"
        ? body.rejectionReason.trim()
        : null,
  });

  if (reviewError) {
    console.error("Branch librarian registration review failed:", reviewError.message);
    return Response.json({ error: "The registration could not be updated. Refresh and try again." }, { status: 409 });
  }

  if (body.status === "approved") {
    if (studentUserId) {
      await Promise.allSettled([
        dispatchNotificationEvent({
          eventType: "registration_approved",
          title: "Your library registration is approved!",
          message: "Welcome to Sahyadri Library. Your branch Librarian approved your registration. Check your email for password setup to access the student portal.",
          branchId: regBranchId,
          targetRoleCode: "student",
          targetUserIds: [studentUserId],
          senderId: userRow.id,
          dedupeKey: `reg-approved-student:${body.requestId}`,
        }),
      ]);
    }

    const inviteResult = await sendStudentPasswordSetup(studentId, redirectTo);
    if (inviteResult.error) {
      console.error("Student was approved but password setup email failed:", inviteResult.error);
      return Response.json({
        message: "Student approved, but the password email could not be sent. Check server email configuration and use Send login link to retry.",
        inviteSent: false,
      });
    }
    return Response.json({
      message: inviteResult.alreadyHasLogin
        ? "Student approved. They already have a login account."
        : "Student approved. Password setup email sent.",
      inviteSent: !inviteResult.alreadyHasLogin,
    });
  }

  if (studentUserId) {
    await Promise.allSettled([
      dispatchNotificationEvent({
        eventType: "registration_rejected",
        title: "Registration update",
        message: body.rejectionReason
          ? `Your registration was declined: ${body.rejectionReason}`
          : "Your registration request was declined. Please contact your branch Librarian.",
        branchId: regBranchId,
        targetRoleCode: "student",
        targetUserIds: [studentUserId],
        senderId: userRow.id,
        dedupeKey: `reg-rejected-student:${body.requestId}`,
      }),
    ]);
  }

  return Response.json({ message: `Student registration for ${studentName} rejected.` });
}
