import { createServerSupabase } from "@/lib/supabase/server";
import { getRazorpayConfig } from "@/lib/razorpay";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const paymentFor = body?.paymentFor || body?.target_type;
  const referenceId = body?.referenceId || body?.membership_id || body?.reference_id;
  const action = body?.action || "purchase";
  if (!["membership", "book_fine", "locker"].includes(paymentFor) || !UUID_REGEX.test(referenceId ?? "")) {
    return Response.json({ error: "Invalid payment target." }, { status: 400 });
  }

  const config = getRazorpayConfig();
  const supabase = await createServerSupabase();
  const db = config.admin || supabase;

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return Response.json({ error: "Please sign in as a student to make payments." }, { status: 401 });
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("id, full_name, email, phone")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!userRow) {
    return Response.json({ error: "Student user profile not found." }, { status: 403 });
  }

  const { data: student } = await db
    .from("students")
    .select("id, branch_id, status, enrollment_no")
    .eq("user_id", userRow.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!student || student.status !== "approved") {
    return Response.json({ error: "Only approved students can make online payments." }, { status: 403 });
  }

  let amount = 0;
  let description = "";

  if (paymentFor === "membership") {
    const todayStr = new Date().toISOString().slice(0, 10);
    const { data: existingActive } = await db
      .from("memberships")
      .select("id, end_date")
      .eq("student_id", student.id)
      .eq("status", "active")
      .gte("end_date", todayStr)
      .limit(1)
      .maybeSingle();

    if (existingActive) {
      return Response.json(
        { error: `You already have an active subscription valid until ${existingActive.end_date}. You can subscribe again after it expires.` },
        { status: 409 }
      );
    }

    const { data: plan, error: planError } = await db
      .from("membership_plans")
      .select("id, name, price, branch_id, is_active")
      .eq("id", referenceId)
      .is("deleted_at", null)
      .maybeSingle();

    if (planError || !plan || !plan.is_active || (plan.branch_id && plan.branch_id !== student.branch_id)) {
      return Response.json({ error: "Selected membership plan is unavailable." }, { status: 404 });
    }
    amount = Number(plan.price);
    description = `Membership: ${plan.name}`;
  } else if (paymentFor === "book_fine") {
    const { data: fine, error: fineError } = await db
      .from("book_fines")
      .select("id, amount, fine_reason, status, student_id")
      .eq("id", referenceId)
      .eq("student_id", student.id)
      .maybeSingle();

    if (fineError || !fine || fine.status !== "unpaid") {
      return Response.json({ error: "Unpaid book fine record not found." }, { status: 404 });
    }
    amount = Number(fine.amount);
    description = `Book fine (${fine.fine_reason})`;
  } else if (paymentFor === "locker") {
    const { data: locker, error: lockerError } = await db
      .from("lockers")
      .select("id, locker_number, monthly_fee, status, branch_id")
      .eq("id", referenceId)
      .eq("branch_id", student.branch_id)
      .is("deleted_at", null)
      .maybeSingle();

    if (lockerError || !locker || locker.status !== "available") {
      return Response.json({ error: "Selected locker is no longer available." }, { status: 404 });
    }
    amount = Number(locker.monthly_fee);
    description = `Locker ${locker.locker_number} (1 month)`;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json({ error: "Invalid payment amount." }, { status: 400 });
  }

  const amountPaise = Math.round(amount * 100);
  const receipt = `${paymentFor.slice(0, 4)}_${student.enrollment_no}_${Date.now()}`.slice(0, 40);

  let mode = "test_scanner";
  let orderId = `order_test_${Date.now()}`;

  if (config.hasRazorpayKeys && config.razorpay) {
    try {
      const rzpOrder = await config.razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: {
          student_id: student.id,
          branch_id: student.branch_id,
          payment_for: paymentFor,
          reference_id: referenceId,
        },
      });
      orderId = rzpOrder.id;
      mode = "razorpay";
    } catch (err) {
      console.error("Razorpay order creation failed, falling back to test scanner:", err?.message || err);
    }
  }

  await db
    .from("payment_orders")
    .insert({
      branch_id: student.branch_id,
      student_id: student.id,
      payment_for: paymentFor,
      reference_id: referenceId,
      amount,
      currency: "INR",
      razorpay_order_id: orderId,
      status: "created",
      metadata: { action, description },
    });

  const upiId = process.env.NEXT_PUBLIC_LIBRARY_UPI_ID || "sahyadrilibrary@razorpay";
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent("Sahyadri Library")}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(description)}&tr=${encodeURIComponent(orderId)}`;

  return Response.json({
    mode,
    orderId,
    amount: amountPaise,
    amountInr: amount,
    currency: "INR",
    keyId: config.keyId || null,
    description,
    upiUri,
    paymentFor,
    referenceId,
    action,
    prefill: {
      name: userRow.full_name ?? "",
      email: userRow.email ?? "",
      contact: userRow.phone ?? "",
    },
  });
}
