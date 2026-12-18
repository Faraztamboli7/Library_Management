"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Printer, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { exportToPDF } from "@/lib/export";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";
import { createPaymentOrder } from "@/lib/razorpay-client";
import RazorpayScannerModal from "@/components/RazorpayScannerModal";
import PaymentSuccessModal from "@/components/PaymentSuccessModal";

export default function StudentMembershipPage() {
  const { ctx, refreshCtx } = useStudentContext();
  const [plans, setPlans] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState(null);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const [plRes, memRes, histRes] = await Promise.all([
      supabase.from("membership_plans").select("*, membership_features(*)").eq("is_active", true).is("deleted_at", null).or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`).order("price"),
      supabase.from("memberships").select("*, membership_plans(name, duration_days, price)").eq("student_id", ctx.studentId).order("end_date", { ascending: false }),
      supabase.from("membership_history").select("*").eq("branch_id", ctx.branchId).order("created_at", { ascending: false }).limit(15),
    ]);
    setPlans(plRes.data ?? []);
    setMemberships(memRes.data ?? []);
    setHistory(histRes.data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startPlanPayment = async (planId, action, busyKey) => {
    setMsg("");
    if (ctx.status !== "approved") {
      setMsg("Your registration must be approved before purchasing a membership.");
      return;
    }
    setPayingId(busyKey);
    try {
      const orderData = await createPaymentOrder({
        paymentFor: "membership",
        referenceId: planId,
        action,
      });
      setPendingOrder(orderData);
    } catch (err) {
      setMsg(err?.message || "Could not start payment.");
    } finally {
      setPayingId(null);
    }
  };

  const purchasePlan = (plan) => startPlanPayment(plan.id, "purchase", plan.id);
  const renewCurrent = (membership) => {
    if (!membership?.plan_id) {
      setMsg("Could not identify the current plan to renew.");
      return;
    }
    startPlanPayment(membership.plan_id, "renew", membership.id);
  };

  const downloadReceipt = (m) => {
    exportToPDF(
      `Membership Receipt - ${ctx.enrollmentNo}`,
      `membership_${m.id.slice(0, 8)}`,
      ["Student", "Plan", "Start Date", "Expiry Date", "Fee (INR)", "Status"],
      [[ctx.fullName, m.membership_plans?.name ?? "", m.start_date, m.end_date, m.membership_plans?.price ?? 0, m.status]]
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Membership & Plans"
        description="Compare plans, pay securely via Razorpay UPI/QR or card, and download receipts."
      />

      {msg && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">{msg}</div>}

      {loading ? <LoadingState /> : (
        <>
          {/* Current Memberships */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">My Subscriptions</h2>
            {memberships.length === 0 ? (
              <p className="text-xs text-slate-400">No active memberships. Choose a plan below to get started.</p>
            ) : (
              memberships.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{m.membership_plans?.name}</p>
                    <p className="text-slate-500">Valid: {m.start_date} → <strong>{m.end_date}</strong></p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={m.status} />
                    <button onClick={() => renewCurrent(m)} disabled={payingId === m.id} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50">
                      {payingId === m.id ? "Processing..." : "Renew"}
                    </button>
                    <button onClick={() => downloadReceipt(m)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
                      <Printer className="h-3.5 w-3.5" /> Receipt
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Available Plans Comparison */}
          <div>
            <h2 className="mb-3 text-sm font-bold text-slate-900">Available Membership Plans</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {plans.map((p) => (
                <div key={p.id} className="flex max-w-[440px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div>
                    <span className="text-[11px] font-semibold uppercase text-indigo-600">{p.plan_type.replace(/_/g, " ")}</span>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">{p.name}</h3>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      ₹{Number(p.price).toLocaleString("en-IN")} <span className="text-xs font-normal text-slate-500">/ {p.duration_days} days</span>
                    </p>
                    <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      {(p.membership_features ?? []).map((f) => (
                        <li key={f.id} className="flex items-center gap-1.5">
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{f.feature_label}: <strong>{f.feature_value}</strong></span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    onClick={() => purchasePlan(p)}
                    disabled={payingId === p.id}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47] disabled:opacity-50"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> {payingId === p.id ? "Opening Razorpay..." : "Pay & Subscribe"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Renewal History */}
          {history.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-900">Membership History</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="flex justify-between py-2">
                    <span className="capitalize font-medium">{h.action_type} — {h.notes}</span>
                    <span>{h.new_end_date ?? "—"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <RazorpayScannerModal
        orderData={pendingOrder}
        onClose={() => setPendingOrder(null)}
        onPaid={async (confirmedReceipt) => {
          setPendingOrder(null);
          setReceipt(confirmedReceipt);
          await loadData();
          refreshCtx?.();
        }}
      />

      <PaymentSuccessModal
        receipt={receipt}
        studentName={ctx?.fullName}
        onClose={() => setReceipt(null)}
      />
    </div>
  );
}
