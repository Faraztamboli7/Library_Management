import { createServerSupabase } from "@/lib/supabase/server";
import { finalizeRazorpayPayment, getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid verification payload." }, { status: 400 });
  }

  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    testMode = false,
    paymentFor,
    referenceId,
    amountInr,
    action = "purchase",
    description = "",
  } = body ?? {};

  if (!razorpay_order_id || !razorpay_payment_id) {
    return Response.json({ error: "Missing payment confirmation fields." }, { status: 400 });
  }

  const config = getRazorpayConfig();
  const supabase = await createServerSupabase();
  const db = config.admin || supabase;

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  if (!testMode) {
    if (!config.hasRazorpayKeys || !razorpay_signature) {
      return Response.json({ error: "Missing Razorpay signature for verification." }, { status: 400 });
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
  } else if (config.hasRazorpayKeys) {
    return Response.json({ error: "Live Razorpay signature is required." }, { status: 400 });
  }

  let fallbackOrder = null;
  if (paymentFor && referenceId && amountInr) {
    const { data: userRow } = await supabase
      .from("users")
      .select("id")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (userRow) {
      const { data: student } = await db
        .from("students")
        .select("id, branch_id")
        .eq("user_id", userRow.id)
        .is("deleted_at", null)
        .maybeSingle();
      if (student) {
        fallbackOrder = {
          branch_id: student.branch_id,
          student_id: student.id,
          payment_for: paymentFor,
          reference_id: referenceId,
          amount: Number(amountInr),
          razorpay_order_id,
          metadata: { action, description },
        };
      }
    }
  }

  const result = await finalizeRazorpayPayment(db, {
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    fallbackOrder,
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
