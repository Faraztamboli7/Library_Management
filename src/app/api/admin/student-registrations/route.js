import { createServerSupabase } from "@/lib/supabase/server";
import { sendStudentPasswordSetup } from "@/lib/auth/password-setup";
import { dispatchNotificationEvent } from "@/lib/notifications/service";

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
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id ?? "") ||
      (!isInvite && !["approved", "rejected"].includes(body.status)) ||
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

  const redirectTo = new URL("/set-password", process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).toString();

  if (isInvite) {
    const result = await sendStudentPasswordSetup(body.studentId, redirectTo, { resend: true });
    if (result.error) {
      return Response.json({ error: result.error }, { status: 409 });
    }
    return Response.json({ message: result.message });
  }

  let studentId;
  let regBranchId = null;
  let studentUserId = null;
  let studentName = "Student";
  const { data: registration, error: registrationError } = await supabase
    .from("student_registration_requests")
    .select("student_id, branch_id, students(user_id, users(full_name))")
    .eq("id", body.requestId)
    .maybeSingle();

  if (body.status === "approved" && (registrationError || !registration)) {
    return Response.json({ error: "The registration request could not be found." }, { status: 404 });
  }
  studentId = registration?.student_id;
  regBranchId = registration?.branch_id ?? null;
  studentUserId = registration?.students?.user_id ?? null;
  studentName = registration?.students?.users?.full_name ?? "Student";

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

  if (body.status === "approved") {
    await Promise.allSettled([
      dispatchNotificationEvent({
        eventType: "registration_approved",
        title: `Registration approved – ${studentName}`,
        message: `${studentName}'s registration was approved by the Owner and is ready for onboarding.`,
        branchId: regBranchId,
        targetRoleCode: "staff",
        senderId: userRow.id,
        dedupeKey: `reg-approved-staff:${body.requestId}`,
      }),
      studentUserId
        ? dispatchNotificationEvent({
            eventType: "registration_approved",
            title: "Your library registration is approved!",
            message: "Welcome to Sahyadri Library. Check your email for password setup to access the student portal.",
            branchId: regBranchId,
            targetRoleCode: "student",
            targetUserIds: [studentUserId],
            senderId: userRow.id,
            dedupeKey: `reg-approved-student:${body.requestId}`,
          })
        : Promise.resolve(),
    ]);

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

  await Promise.allSettled([
    dispatchNotificationEvent({
      eventType: "registration_rejected",
      title: `Registration declined – ${studentName}`,
      message: `${studentName}'s registration request was declined by the Owner.`,
      branchId: regBranchId,
      targetRoleCode: "staff",
      senderId: userRow.id,
      dedupeKey: `reg-rejected-staff:${body.requestId}`,
    }),
    studentUserId
      ? dispatchNotificationEvent({
          eventType: "registration_rejected",
          title: "Registration update",
          message: body.rejectionReason
            ? `Your registration was declined: ${body.rejectionReason}`
            : "Your registration request was declined. Please contact branch staff.",
          branchId: regBranchId,
          targetRoleCode: "student",
          targetUserIds: [studentUserId],
          senderId: userRow.id,
          dedupeKey: `reg-rejected-student:${body.requestId}`,
        })
      : Promise.resolve(),
  ]);

  return Response.json({ message: "Student registration rejected." });
}
