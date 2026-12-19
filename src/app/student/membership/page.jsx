"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Printer, Check, Lock, CheckCircle2, Sparkles } from "lucide-react";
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const activeSubscription = memberships.find(
    (m) => m.status === "active" && m.end_date >= todayStr
  );
  const visibleMemberships = memberships.filter(
    (m) => m.status !== "active" || m.id === activeSubscription?.id
  );

  const startPlanPayment = async (plan, action, busyKey) => {
    setMsg("");
    if (ctx.status !== "approved") {
      setMsg("Your registration must be approved before purchasing a membership.");
      return;
    }
    if (activeSubscription) {
      setMsg(`You already have an active subscription valid until ${activeSubscription.end_date}. New purchases and renewals are locked until it expires.`);
      return;
    }
    setPayingId(busyKey);
    try {
      const orderData = await createPaymentOrder({
        paymentFor: "membership",
        referenceId: plan.id,
        target_type: "membership",
        membership_id: plan.id,
        student_id: ctx.studentId,
        amount: Number(plan.price),
        action,
      });
      setPendingOrder(orderData);
    } catch (err) {
      setMsg(err?.message || "Could not start payment.");
    } finally {
      setPayingId(null);
    }
  };

  const purchasePlan = (plan) => startPlanPayment(plan, "purchase", plan.id);
  const renewCurrent = (membership) => {
    if (!membership?.plan_id) {
      setMsg("Could not identify the current plan to renew.");
      return;
    }
    const matchedPlan = plans.find((p) => p.id === membership.plan_id) || {
      id: membership.plan_id,
      price: membership.membership_plans?.price ?? 0,
    };
    startPlanPayment(matchedPlan, "renew", membership.id);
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
          <div className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0B3D33]">My Subscriptions</h2>
              {activeSubscription && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Active till {activeSubscription.end_date}
                </span>
              )}
            </div>
            {activeSubscription && (
              <p className="rounded-xl border border-[#dce8e4] bg-[#f7fbf9] px-3.5 py-2 text-xs text-[#355E56]">
                One active subscription is allowed per student. New plan purchases and renewals are locked until <strong>{activeSubscription.end_date}</strong> expires.
              </p>
            )}
            {visibleMemberships.length === 0 ? (
              <p className="text-xs text-slate-400">No active memberships. Choose a plan below to get started.</p>
            ) : (
              visibleMemberships.map((m) => {
                const isExpired = todayStr > m.end_date || m.status === "expired";
                const canRenew = !activeSubscription && isExpired;
                return (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{m.membership_plans?.name}</p>
                      <p className="text-slate-500">Valid: {m.start_date} → <strong>{m.end_date}</strong></p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={isExpired && m.status === "active" ? "expired" : m.status} />
                      <button
                        onClick={() => renewCurrent(m)}
                        disabled={!canRenew || payingId === m.id}
                        title={activeSubscription ? `Locked until ${activeSubscription.end_date}` : "Renew this plan"}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {!canRenew && <Lock className="h-3 w-3" />}
                        {payingId === m.id ? "Processing..." : canRenew ? "Renew" : "Locked"}
                      </button>
                      <button onClick={() => downloadReceipt(m)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">
                        <Printer className="h-3.5 w-3.5" /> Receipt
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Available Plans Comparison */}
          <div>
            <h2 className="mb-3 text-sm font-bold text-[#0B3D33]">Available Membership Plans</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {plans.map((p) => {
                const isCurrentActivePlan = activeSubscription?.plan_id === p.id;
                const isLockedByActive = Boolean(activeSubscription) && !isCurrentActivePlan;
                const tierLabel = p.plan_type === "mpsc_premium"
                  ? "Premium Tier"
                  : p.plan_type === "study_hall_only"
                    ? "Study Hall"
                    : "Library";
                return (
                  <div
                    key={p.id}
                    className={`group flex max-w-[440px] flex-col justify-between rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${
                      isCurrentActivePlan
                        ? "border-[#0B3D33] bg-[#f7fbf9] ring-2 ring-[#0B3D33]/15 shadow-sm"
                        : "border-slate-200 bg-white shadow-xs hover:border-[#0B3D33]/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          p.plan_type === "mpsc_premium"
                            ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                            : "bg-[#E6F4F2] text-[#0B3D33]"
                        }`}>
                          {p.plan_type === "mpsc_premium" && <Sparkles className="h-3 w-3" />}
                          {tierLabel}
                        </span>
                        {isCurrentActivePlan && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0B3D33] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                            <CheckCircle2 className="h-3 w-3" /> Active Plan
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2.5 text-base font-bold text-slate-900">{p.name}</h3>
                      <p className="mt-2 text-2xl font-bold text-[#0B3D33]">
                        ₹{Number(p.price).toLocaleString("en-IN")} <span className="text-xs font-normal text-slate-500">/ {p.duration_days} days</span>
                      </p>
                      <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                        {(p.membership_features ?? []).map((f) => (
                          <li key={f.id} className="flex items-center gap-1.5">
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{f.feature_label}: <strong>{f.feature_value}</strong></span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {isCurrentActivePlan ? (
                      <button
                        type="button"
                        disabled
                        className="mt-4 inline-flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-[#0B3D33] py-2.5 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Active Plan (Till {activeSubscription.end_date})
                      </button>
                    ) : isLockedByActive ? (
                      <button
                        type="button"
                        disabled
                        title={`Locked until your active plan expires on ${activeSubscription.end_date}`}
                        className="mt-4 inline-flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-[#0B3D33] py-2.5 text-xs font-semibold text-white"
                      >
                        <Lock className="h-3.5 w-3.5" /> Locked
                      </button>
                    ) : (
                      <button
                        onClick={() => purchasePlan(p)}
                        disabled={payingId === p.id}
                        className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B3D33] py-2.5 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50"
                      >
                        <CreditCard className="h-3.5 w-3.5" /> {payingId === p.id ? "Generating QR..." : "Pay & Subscribe"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Renewal History */}
          {history.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-bold text-[#0B3D33]">Membership History</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Activity</th>
                      <th className="px-5 py-3 font-semibold">Details</th>
                      <th className="px-5 py-3 text-right font-semibold">Valid Until</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((h) => (
                      <tr key={h.id} className="transition hover:bg-[#f7fbf9]">
                        <td className="px-5 py-3">
                          <span className="inline-flex rounded-full bg-[#E6F4F2] px-2.5 py-1 font-semibold capitalize text-[#0B3D33]">
                            {String(h.action_type ?? "activity").replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="max-w-md px-5 py-3 font-medium text-slate-700">{h.notes || "—"}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-slate-700">{h.new_end_date ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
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
