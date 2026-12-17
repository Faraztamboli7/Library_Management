import { dispatchNotificationEvent, createServiceAdmin } from "@/lib/notifications/service";
import { verifyWebhookSignature } from "@/lib/notifications/webhooks";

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
  const rawBody = await request.text();
  const signature = request.headers.get("x-librarypro-signature");
  const timestamp = request.headers.get("x-librarypro-timestamp");
  const secret =
    process.env.NOTIFICATION_WEBHOOK_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "librarypro-webhook-secret";

  if (!verifyWebhookSignature(rawBody, signature, secret, timestamp)) {
    return Response.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    typeof body.message !== "string" ||
    !body.message.trim()
  ) {
    return Response.json({ error: "title and message are required" }, { status: 400 });
  }

  const admin = createServiceAdmin();
  if (admin) {
    try {
      await admin.from("audit_logs").insert({
        branch_id: body.branchId || null,
        action: "WEBHOOK_RECEIVED",
        table_name: "notification_webhooks",
        new_values: {
          eventType: body.eventType || "system",
          title: body.title || null,
          receivedAt: new Date().toISOString(),
        },
      });
    } catch {
      // Non-blocking audit log
    }
  }

  const result = await dispatchNotificationEvent({
    eventType: body.eventType || "system",
    title: body.title,
    message: body.message,
    branchId: body.branchId || null,
    targetRoleCode: body.targetRoleCode || null,
    targetUserIds: body.targetUserIds || [],
    dedupeKey: body.dedupeKey || `webhook:${timestamp}:${body.eventType}:${body.title}`,
    metadata: body.metadata || {},
  });
  return notificationResultResponse(result);
}
