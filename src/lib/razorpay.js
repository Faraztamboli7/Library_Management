import "server-only";
import crypto from "crypto";
import Razorpay from "razorpay";
import { createClient } from "@supabase/supabase-js";
import { dispatchNotificationEvent } from "@/lib/notifications/service";

export function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const hasRazorpayKeys = Boolean(keyId && keySecret);

  return {
    hasRazorpayKeys,
    keyId,
    keySecret,
    razorpay: hasRazorpayKeys ? new Razorpay({ key_id: keyId, key_secret: keySecret }) : null,
    admin: supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null,
  };
}

export function verifyRazorpaySignature(orderId, paymentId, signature, keySecret) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signature), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyWebhookSignature(rawBody, signature, webhookSecret) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signature), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function finalizeRazorpayPayment(db, { razorpayOrderId, razorpayPaymentId, fallbackOrder = null }) {
  let order = null;
  const { data: existingOrder, error: orderError } = await db
    .from("payment_orders")
    .select("*")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();

  if (!orderError && existingOrder) {
    order = existingOrder;
  } else if (fallbackOrder) {
    order = { ...fallbackOrder, id: null, status: "created" };
  } else {
    return { error: "Payment order record not found.", status: 404 };
  }

  if (order.status === "paid") {
    const { data: existingPayment } = await db
      .from("payments")
      .select("*, payment_methods(name)")
      .eq("gateway_transaction_id", order.razorpay_payment_id || razorpayPaymentId)
      .maybeSingle();

    return { alreadyPaid: true, order, payment: existingPayment };
  }

  const { data: methodRow, error: methodError } = await db
    .from("payment_methods")
    .select("id, name")
    .eq("code", "razorpay")
    .maybeSingle();

  if (methodError || !methodRow) {
    return { error: "Razorpay payment method is not configured in payment_methods.", status: 500 };
  }

  const paidAt = new Date().toISOString();
  let updatedOrder = order;

  if (order.id) {
    const { data: savedOrder, error: updateOrderError } = await db
      .from("payment_orders")
      .update({
        status: "paid",
        razorpay_payment_id: razorpayPaymentId,
        paid_at: paidAt,
      })
      .eq("id", order.id)
      .eq("status", "created")
      .select("*")
      .maybeSingle();

    if (updateOrderError) {
      return { error: updateOrderError.message, status: 500 };
    }

    if (!savedOrder) {
      const { data: existingPayment } = await db
        .from("payments")
        .select("*, payment_methods(name)")
        .eq("gateway_transaction_id", razorpayPaymentId)
        .maybeSingle();
      return { alreadyPaid: true, order, payment: existingPayment };
    }
    updatedOrder = savedOrder;
  }

  const { data: paymentRow, error: paymentError } = await db
    .from("payments")
    .insert({
      branch_id: order.branch_id,
      student_id: order.student_id,
      payment_method_id: methodRow.id,
      payment_for: order.payment_for,
      reference_id: order.reference_id,
      amount: order.amount,
      payment_mode: "online",
      gateway_transaction_id: razorpayPaymentId,
      status: "completed",
      paid_at: paidAt,
      notes: `Razorpay order ${razorpayOrderId}`,
    })
    .select("*, payment_methods(name)")
    .single();

  if (paymentError) {
    return { error: paymentError.message, status: 500 };
  }

  let outcomeSummary = "Payment completed.";

  if (order.payment_for === "book_fine") {
    const { error: fineError } = await db
      .from("book_fines")
      .update({ status: "paid", payment_id: paymentRow.id })
      .eq("id", order.reference_id)
      .eq("student_id", order.student_id);

    if (fineError) {
      return { error: fineError.message, status: 500 };
    }
    outcomeSummary = "Book fine marked as paid.";
  } else if (order.payment_for === "membership") {
    const { data: plan, error: planError } = await db
      .from("membership_plans")
      .select("id, name, duration_days")
      .eq("id", order.reference_id)
      .maybeSingle();

    if (planError || !plan) {
      return { error: "Membership plan could not be found.", status: 404 };
    }

    const { data: activeMem } = await db
      .from("memberships")
      .select("id, end_date")
      .eq("student_id", order.student_id)
      .eq("status", "active")
      .order("end_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    const todayStr = new Date().toISOString().slice(0, 10);
    const baseDate = activeMem && activeMem.end_date >= todayStr
      ? new Date(`${activeMem.end_date}T00:00:00Z`)
      : new Date(`${todayStr}T00:00:00Z`);
    const endDate = new Date(baseDate.getTime() + Number(plan.duration_days) * 86400000)
      .toISOString()
      .slice(0, 10);

    if (activeMem && order.metadata?.action === "renew") {
      await db
        .from("memberships")
        .update({ end_date: endDate, plan_id: plan.id })
        .eq("id", activeMem.id);

      await db.from("membership_history").insert({
        membership_id: activeMem.id,
        branch_id: order.branch_id,
        action_type: "renewed",
        previous_end_date: activeMem.end_date,
        new_end_date: endDate,
        renewal_amount: order.amount,
        notes: `Renewed online via Razorpay (${razorpayPaymentId})`,
      });
      outcomeSummary = `${plan.name} renewed until ${endDate}.`;
    } else {
      const { data: newMem, error: memInsertError } = await db
        .from("memberships")
        .insert({
          student_id: order.student_id,
          branch_id: order.branch_id,
          plan_id: plan.id,
          start_date: todayStr,
          end_date: endDate,
          status: "active",
        })
        .select("id")
        .single();

      if (memInsertError) {
        return { error: memInsertError.message, status: 500 };
      }

      await db.from("membership_history").insert({
        membership_id: newMem.id,
        branch_id: order.branch_id,
        action_type: "created",
        new_end_date: endDate,
        renewal_amount: order.amount,
        notes: `Purchased online via Razorpay (${razorpayPaymentId})`,
      });
      outcomeSummary = `${plan.name} activated until ${endDate}.`;
    }
  } else if (order.payment_for === "locker") {
    const startDate = new Date().toISOString().slice(0, 10);
    const endDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const { error: allocError } = await db
      .from("locker_allocations")
      .insert({
        branch_id: order.branch_id,
        locker_id: order.reference_id,
        student_id: order.student_id,
        start_date: startDate,
        end_date: endDate,
        status: "active",
      });

    if (allocError) {
      return { error: allocError.message, status: 500 };
    }

    await db
      .from("lockers")
      .update({ status: "occupied" })
      .eq("id", order.reference_id);

    outcomeSummary = `Locker allocated until ${endDate}.`;
  }

  const { data: studentInfo } = await db
    .from("students")
    .select("user_id, users(full_name)")
    .eq("id", order.student_id)
    .maybeSingle();

  await Promise.allSettled([
    dispatchNotificationEvent({
      eventType: order.payment_for === "book_fine" ? "fine_paid" : "payment_received",
      title: `Online payment received – ₹${Number(order.amount).toLocaleString("en-IN")}`,
      message: `${studentInfo?.users?.full_name ?? "Student"} paid ₹${order.amount} for ${order.payment_for.replace("_", " ")} (${razorpayPaymentId}).`,
      branchId: order.branch_id,
      targetRoleCode: "staff",
      dedupeKey: `rzp-staff:${razorpayPaymentId}`,
      clientOverride: db,
    }),
    studentInfo?.user_id
      ? dispatchNotificationEvent({
          eventType: order.payment_for === "book_fine" ? "fine_paid" : "payment_received",
          title: "Payment successful",
          message: `Your payment of ₹${order.amount} (${razorpayPaymentId}) was confirmed. ${outcomeSummary}`,
          branchId: order.branch_id,
          targetRoleCode: "student",
          targetUserIds: [studentInfo.user_id],
          dedupeKey: `rzp-student:${razorpayPaymentId}`,
          clientOverride: db,
        })
      : Promise.resolve(),
  ]);

  return {
    alreadyPaid: false,
    order: updatedOrder,
    payment: paymentRow,
    outcomeSummary,
  };
}
