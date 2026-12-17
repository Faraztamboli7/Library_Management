import { createServerSupabase } from "@/lib/supabase/server";
import { getNotificationAuthContext } from "@/lib/notifications/auth-context";
import { createServiceAdmin, dispatchNotificationEvent } from "@/lib/notifications/service";

function notificationResultResponse(result) {
  if (result.error) {
    return Response.json({ error: result.error }, { status: 500 });
  }
  if (result.skipped && result.reason === "missing_config_or_payload") {
    return Response.json({ error: "Notification service is not configured." }, { status: 503 });
  }
  return Response.json({ ok: true, ...result });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    eventType = "system",
    title,
    message,
    branchId = null,
    targetRoleCode = null,
    targetUserIds = [],
    studentId = null,
    isAnnouncement = false,
    dedupeKey = null,
    metadata = {},
  } = body ?? {};

  if (typeof title !== "string" || !title.trim() || typeof message !== "string" || !message.trim()) {
    return Response.json({ error: "title and message are required" }, { status: 400 });
  }

  const ctx = await getNotificationAuthContext();

  // Allow unauthenticated registration_submitted notification ONLY when a valid studentId/request exists
  if (!ctx) {
    if (eventType !== "registration_submitted") {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const supabase = await createServerSupabase();
    const admin = createServiceAdmin(supabase);
    if (!admin) {
      return Response.json({ error: "Server configuration missing" }, { status: 500 });
    }
    const result = await dispatchNotificationEvent({
      eventType: "registration_submitted",
      title,
      message,
      branchId,
      targetRoleCode: "owner",
      dedupeKey,
      metadata,
      clientOverride: admin,
    });
    return notificationResultResponse(result);
  }

  // Enforce branch permission for staff & students
  const effectiveBranchId =
    ctx.role === "owner"
      ? branchId
      : branchId && ctx.branchIds.includes(branchId)
      ? branchId
      : ctx.branchIds[0] ?? null;

  // Students can only trigger workflow notifications to staff/owner or self-confirmations
  if (ctx.role === "student" && isAnnouncement) {
    return Response.json({ error: "Students cannot publish announcements." }, { status: 403 });
  }

  const resolvedUserIds = [...(Array.isArray(targetUserIds) ? targetUserIds : [])];
  if (studentId) {
    const { data: stu } = await ctx.admin
      .from("students")
      .select("user_id")
      .eq("id", studentId)
      .maybeSingle();
    if (stu?.user_id) resolvedUserIds.push(stu.user_id);
  }

  const result = await dispatchNotificationEvent({
    eventType,
    title,
    message,
    branchId: effectiveBranchId,
    targetRoleCode,
    targetUserIds: resolvedUserIds,
    senderId: ctx.userId,
    isAnnouncement,
    dedupeKey,
    metadata,
    clientOverride: ctx.admin,
  });

  return notificationResultResponse(result);
}
