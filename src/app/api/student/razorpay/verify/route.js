import { createServerSupabase } from "@/lib/supabase/server";
import { finalizeRazorpayPayment, getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid verification payload." }, { status: 400 });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body ?? {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return Response.json({ error: "Missing Razorpay payment confirmation fields." }, { status: 400 });
  }

  const config = getRazorpayConfig();
  if (config.error) {
    return Response.json({ error: config.error }, { status: 500 });
  }

  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const isValid = verifyRazorpaySignature(
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    config.keySecret
  );

  if (!isValid) {
    return Response.json({ error: "Payment signature verification failed." }, { status: 400 });
  }

  const result = await finalizeRazorpayPayment(config.admin, {
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });

  if (result.error) {
    return Response.json({ error: result.error }, { status: result.status || 500 });
  }

  return Response.json({
    verified: true,
    alreadyPaid: result.alreadyPaid,
    payment: result.payment,
    outcomeSummary: result.outcomeSummary,
  });
}
