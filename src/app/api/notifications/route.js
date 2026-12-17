import { getNotificationAuthContext } from "@/lib/notifications/auth-context";
import { resolveNotificationLink } from "@/lib/notifications/service";

export async function GET(request) {
  const ctx = await getNotificationAuthContext();
  if (!ctx) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(Number(searchParams.get("limit") || 40), 100);

  // Fetch recipient records for this user
  const { data: recipientRows } = await ctx.admin
    .from("notification_recipients")
    .select("notification_id, is_read, read_at")
    .eq("user_id", ctx.userId);

  const recipientMap = new Map();
  (recipientRows ?? []).forEach((r) => recipientMap.set(r.notification_id, r));

  // Fetch notifications scoped to role & branch (or directly addressed via notification_recipients)
  let query = ctx.admin
    .from("notifications")
    .select("*, branches(code, name)")
    .order("published_at", { ascending: false })
    .limit(limit);

  const roleFilter = `target_role_code.is.null,target_role_code.eq.${ctx.role}`;
  query = query.or(roleFilter);
  if (ctx.role !== "owner") {
    if (ctx.branchIds.length > 0) {
      query = query.or(`branch_id.is.null,branch_id.in.(${ctx.branchIds.join(",")})`);
    } else {
      query = query.is("branch_id", null);
    }
  }

  const { data: scopedNotifs, error } = await query;
  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // Also include any direct notifications addressed specifically to this user that might not match broadcast filter
  const scopedIds = new Set((scopedNotifs ?? []).map((n) => n.id));
  const missingRecipientIds = (recipientRows ?? [])
    .map((r) => r.notification_id)
    .filter((id) => !scopedIds.has(id));

  let directNotifs = [];
  if (missingRecipientIds.length > 0) {
    const { data: extra } = await ctx.admin
      .from("notifications")
      .select("*, branches(code, name)")
      .in("id", missingRecipientIds.slice(0, 30))
      .order("published_at", { ascending: false });
    directNotifs = extra ?? [];
  }

  const merged = [...(scopedNotifs ?? []), ...directNotifs]
    .sort((a, b) => new Date(b.published_at) - new Date(a.published_at))
    .slice(0, limit)
    .map((n) => {
      const rec = recipientMap.get(n.id);
      const isRead = rec ? Boolean(rec.is_read) : false;
      return {
        ...n,
        is_read: isRead,
        read_at: rec?.read_at ?? null,
        action_url: resolveNotificationLink(
          ctx.role,
          n.event_type || n.notification_type
        ),
      };
    });

  const unreadCount = merged.filter((n) => !n.is_read).length;

  return Response.json({
    notifications: merged,
    unreadCount,
    role: ctx.role,
  });
}
