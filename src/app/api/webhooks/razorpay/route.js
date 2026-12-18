import { finalizeRazorpayPayment, getRazorpayConfig, verifyWebhookSignature } from "@/lib/razorpay";

export async function POST(request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = request.headers.get("x-razorpay-signature");
  const rawBody = await request.text();

  if (!webhookSecret || !verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (event?.event === "payment.captured" || event?.event === "order.paid") {
    const paymentEntity = event.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;
    if (orderId && paymentId) {
      const config = getRazorpayConfig();
      if (!config.error) {
        await finalizeRazorpayPayment(config.admin, {
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
        });
      }
    }
  }

  return Response.json({ received: true });
}
