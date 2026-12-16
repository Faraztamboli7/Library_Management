import { getNotificationAuthContext } from "@/lib/notifications/auth-context";
import { notificationBus } from "@/lib/notifications/realtime-bus";
import { resolveNotificationLink } from "@/lib/notifications/service";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const ctx = await getNotificationAuthContext();
  if (!ctx) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (eventName, data) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Stream closed
        }
      };

      send("connected", { userId: ctx.userId, role: ctx.role });

      const onNotification = (payload) => {
        const isDirectRecipient =
          Array.isArray(payload.recipientUserIds) &&
          payload.recipientUserIds.includes(ctx.userId);
        const roleMatches =
          !payload.target_role_code || payload.target_role_code === ctx.role;
        const branchMatches =
          ctx.role === "owner" ||
          !payload.branch_id ||
          ctx.branchIds.includes(payload.branch_id);

        if (isDirectRecipient || (roleMatches && branchMatches)) {
          send("notification", {
            ...payload,
            is_read: false,
            action_url: resolveNotificationLink(ctx.role, payload.eventType || payload.notification_type),
          });
        }
      };

      notificationBus.on("notification", onNotification);

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 25000);

      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        notificationBus.off("notification", onNotification);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
