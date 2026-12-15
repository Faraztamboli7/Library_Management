"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, RefreshCw, Printer, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { exportToPDF } from "@/lib/export";
import { PageHeader, StatusBadge, LoadingState, PillSelect } from "@/components/ui";

export default function StudentMembershipPage() {
  const { ctx } = useStudentContext();
  const [plans, setPlans] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [history, setHistory] = useState([]);
  const [methods, setMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const [plRes, memRes, histRes, pmRes] = await Promise.all([
      supabase.from("membership_plans").select("*, membership_features(*)").eq("is_active", true).is("deleted_at", null).or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`).order("price"),
      supabase.from("memberships").select("*, membership_plans(name, duration_days, price)").eq("student_id", ctx.studentId).order("end_date", { ascending: false }),
      supabase.from("membership_history").select("*").eq("branch_id", ctx.branchId).order("created_at", { ascending: false }).limit(15),
      supabase.from("payment_methods").select("*").eq("is_active", true).eq("is_online", true),
    ]);
    setPlans(plRes.data ?? []);
    setMemberships(memRes.data ?? []);
    setHistory(histRes.data ?? []);
    const pms = pmRes.data ?? [];
    setMethods(pms);
    if (pms.length > 0 && !selectedMethod) setSelectedMethod(String(pms[0].id));
    setLoading(false);
  }, [ctx, selectedMethod]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const purchasePlan = async (plan) => {
    setMsg("");
    if (ctx.status !== "approved") {
      setMsg("Your registration must be approved by Owner/Admin before purchasing a membership.");
      return;
    }
    if (!selectedMethod) {
      setMsg("Please select a payment method.");
      return;
    }
    const supabase = createClient();
    const start = new Date().toISOString().slice(0, 10);
    const endD = new Date();
    endD.setDate(endD.getDate() + Number(plan.duration_days));
    const end = endD.toISOString().slice(0, 10);

    const txId = `ONLINE-${Date.now()}`;
    const { data: mem, error: memError } = await supabase
      .from("memberships")
      .insert({
        student_id: ctx.studentId,
        branch_id: ctx.branchId,
        plan_id: plan.id,
        start_date: start,
        end_date: end,
        status: "active",
      })
      .select()
      .single();

    if (memError || !mem) {
      setMsg(memError?.message ?? "Could not create the membership.");
      return;
    }
    const [{ error: paymentError }, { error: historyError }] = await Promise.all([
      supabase.from("payments").insert({
        branch_id: ctx.branchId,
        student_id: ctx.studentId,
        payment_method_id: Number(selectedMethod),
        payment_for: "membership",
        reference_id: mem.id,
        amount: plan.price,
        payment_mode: "online",
        gateway_transaction_id: txId,
        status: "completed",
      }),
      supabase.from("membership_history").insert({
        membership_id: mem.id,
        branch_id: ctx.branchId,
        action_type: "created",
        new_end_date: end,
        renewal_amount: plan.price,
        performed_by: ctx.userId,
        notes: `Self-purchased ${plan.name} (${txId})`,
      }),
    ]);
    if (paymentError || historyError) {
      setMsg(paymentError?.message ?? historyError?.message);
    } else {
      setMsg(`Activated ${plan.name} until ${end}! Receipt TXN: ${txId}`);
    }
    loadData();
  };

  const renewCurrent = async (m) => {
    setMsg("");
    if (!selectedMethod) {
      setMsg("Please select a payment method.");
      return;
    }
    const supabase = createClient();
    const days = m.membership_plans?.duration_days ?? 30;
    const base = new Date(m.end_date) > new Date() ? new Date(m.end_date) : new Date();
    base.setDate(base.getDate() + days);
    const newEnd = base.toISOString().slice(0, 10);

    const { error: updateError } = await supabase.from("memberships").update({ end_date: newEnd, status: "active" }).eq("id", m.id);
    if (updateError) {
      setMsg(updateError.message);
      return;
    }
    const [{ error: paymentError }, { error: historyError }] = await Promise.all([
      supabase.from("payments").insert({
      branch_id: ctx.branchId,
      student_id: ctx.studentId,
      payment_method_id: Number(selectedMethod),
      payment_for: "membership",
      reference_id: m.id,
      amount: m.membership_plans?.price ?? 0,
      payment_mode: "online",
      gateway_transaction_id: `REN-${Date.now()}`,
      status: "completed",
      }),
      supabase.from("membership_history").insert({
      membership_id: m.id,
      branch_id: ctx.branchId,
      action_type: "renewed",
      previous_end_date: m.end_date,
      new_end_date: newEnd,
      renewal_amount: m.membership_plans?.price ?? 0,
      performed_by: ctx.userId,
      notes: "Self-renewed online",
      }),
    ]);
    if (paymentError || historyError) {
      setMsg(paymentError?.message ?? historyError?.message);
      return;
    }
    setMsg(`Membership renewed until ${newEnd}!`);
    loadData();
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
        description="Compare plans, purchase or renew memberships online, and download receipts"
        actions={
          <PillSelect value={selectedMethod} onChange={(e) => setSelectedMethod(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium">
            {methods.map((m) => <option key={m.id} value={m.id}>Pay via {m.name}</option>)}
          </PillSelect>
        }
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}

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
                    <button onClick={() => renewCurrent(m)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100">
                      <RefreshCw className="h-3.5 w-3.5" /> Renew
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((p) => (
                <div key={p.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Purchase Plan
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
    </div>
  );
}
