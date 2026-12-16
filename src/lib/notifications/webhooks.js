import "server-only";
import crypto from "crypto";

const MAX_ATTEMPTS = 3;

export function signWebhookPayload(rawBody, secret, timestamp) {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(`${timestamp}.${rawBody}`);
  return `sha256=${hmac.digest("hex")}`;
}

export function verifyWebhookSignature(rawBody, signatureHeader, secret, timestampHeader) {
  if (!signatureHeader || !secret || !timestampHeader) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) {
    return false;
  }
  const expected = signWebhookPayload(rawBody, secret, timestampHeader);
  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function postWithRetries(url, bodyString, headers) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: bodyString,
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        return { ok: true, status: response.status, attempts: attempt };
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (err) {
      lastError = err;
    }
    if (attempt < MAX_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  return { ok: false, status: 0, attempts: MAX_ATTEMPTS, error: lastError?.message ?? "Delivery failed" };
}

export async function dispatchExternalWebhooks(admin, eventPayload) {
  const targets = [
    { channel: "webhook", url: process.env.NOTIFICATION_WEBHOOK_URL },
    { channel: "email", url: process.env.EMAIL_WEBHOOK_URL },
    { channel: "sms", url: process.env.SMS_WEBHOOK_URL },
    { channel: "whatsapp", url: process.env.WHATSAPP_WEBHOOK_URL },
  ].filter((t) => Boolean(t.url));

  if (targets.length === 0) {
    return [];
  }

  const secret =
    process.env.NOTIFICATION_WEBHOOK_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "librarypro-webhook-secret";
  const timestamp = String(Date.now());
  const rawBody = JSON.stringify(eventPayload);
  const signature = signWebhookPayload(rawBody, secret, timestamp);

  const results = [];
  for (const target of targets) {
    const res = await postWithRetries(target.url, rawBody, {
      "Content-Type": "application/json",
      "X-LibraryPro-Event": eventPayload.eventType || "notification",
      "X-LibraryPro-Timestamp": timestamp,
      "X-LibraryPro-Signature": signature,
      "X-LibraryPro-Channel": target.channel,
    });
    results.push({ channel: target.channel, ...res });

    if (admin) {
      try {
        await admin.from("audit_logs").insert({
          branch_id: eventPayload.branchId || null,
          user_id: eventPayload.senderId || null,
          action: res.ok ? "WEBHOOK_SENT" : "WEBHOOK_FAILED",
          table_name: "notification_webhooks",
          record_id: eventPayload.notificationId || null,
          new_values: {
            channel: target.channel,
            eventType: eventPayload.eventType,
            status: res.status,
            attempts: res.attempts,
            error: res.error || null,
          },
        });
      } catch {
        // Non-blocking webhook audit log
      }
    }
  }
  return results;
}
