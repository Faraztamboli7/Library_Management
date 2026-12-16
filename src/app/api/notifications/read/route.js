import { getNotificationAuthContext } from "@/lib/notifications/auth-context";

export async function PATCH(request) {
  const ctx = await getNotificationAuthContext();
  if (!ctx) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (body?.markAll) {
    // Upsert read status for all visible notifications for this user
    let query = ctx.admin.from("notifications").select("id").limit(100);
    if (ctx.role !== "owner") {
      query = query.or(`target_role_code.is.null,target_role_code.eq.${ctx.role}`);
      if (ctx.branchIds.length > 0) {
        query = query.or(`branch_id.is.null,branch_id.in.(${ctx.branchIds.join(",")})`);
      } else {
        query = query.is("branch_id", null);
      }
    }
    const { data: visible } = await query;
    const { data: existingRecs } = await ctx.admin
      .from("notification_recipients")
      .select("notification_id")
      .eq("user_id", ctx.userId);

    const allIds = Array.from(
      new Set([
        ...(visible ?? []).map((n) => n.id),
        ...(existingRecs ?? []).map((r) => r.notification_id),
      ])
    );

    if (allIds.length > 0) {
      const rows = allIds.map((id) => ({
        notification_id: id,
        user_id: ctx.userId,
        is_read: true,
        read_at: now,
      }));
      await ctx.admin
        .from("notification_recipients")
        .upsert(rows, { onConflict: "notification_id,user_id" });
    }

    return Response.json({ success: true, markedCount: allIds.length });
  }

  const notificationId = body?.notificationId;
  if (!notificationId) {
    return Response.json({ error: "notificationId or markAll is required" }, { status: 400 });
  }

  const { error } = await ctx.admin.from("notification_recipients").upsert(
    {
      notification_id: notificationId,
      user_id: ctx.userId,
      is_read: true,
      read_at: now,
    },
    { onConflict: "notification_id,user_id" }
  );

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ success: true, notificationId });
}
