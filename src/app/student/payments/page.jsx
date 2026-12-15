"use client";

import React, { useCallback, useEffect, useState } from "react";
import { IndianRupee, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { exportToPDF } from "@/lib/export";
import { PageHeader, StatusBadge, LoadingState, PillSelect } from "@/components/ui";

export default function StudentPaymentsPage() {
  const { ctx } = useStudentContext();
  const [payments, setPayments] = useState([]);
  const [fines, setFines] = useState([]);
  const [methods, setMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const [pRes, fRes, mRes] = await Promise.all([
      supabase.from("payments").select("*, payment_methods(name)").eq("student_id", ctx.studentId).order("paid_at", { ascending: false }),
      supabase.from("book_fines").select("*").eq("student_id", ctx.studentId).eq("status", "unpaid"),
      supabase.from("payment_methods").select("*").eq("is_active", true).eq("is_online", true),
    ]);
    setPayments(pRes.data ?? []);
    setFines(fRes.data ?? []);
    const pms = mRes.data ?? [];
    setMethods(pms);
    if (pms.length > 0 && !selectedMethod) setSelectedMethod(String(pms[0].id));
    setLoading(false);
  }, [ctx, selectedMethod]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const payFine = async (fine) => {
    const supabase = createClient();
    const txId = `FINE-ONL-${Date.now()}`;
    const { data: p } = await supabase
      .from("payments")
      .insert({
        branch_id: ctx.branchId,
        student_id: ctx.studentId,
        payment_method_id: Number(selectedMethod),
        payment_for: "book_fine",
        reference_id: fine.id,
        amount: fine.amount,
        payment_mode: "online",
        gateway_transaction_id: txId,
        status: "completed",
      })
      .select()
      .single();
    if (p) {
      await supabase.from("book_fines").update({ status: "paid", payment_id: p.id }).eq("id", fine.id);
      setMsg(`Fine of ₹${fine.amount} paid! TXN: ${txId}`);
    }
    loadData();
  };

  const downloadReceipt = (p) => {
    exportToPDF(
      `Student Payment Receipt`,
      `receipt_${p.id.slice(0, 8)}`,
      ["Transaction ID", "Student", "Purpose", "Method", "Amount (INR)", "Date", "Status"],
      [[p.gateway_transaction_id ?? p.id.slice(0, 8), ctx.fullName, p.payment_for, p.payment_methods?.name ?? "", p.amount, p.paid_at?.slice(0, 10), p.status]]
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Receipts"
        description="Pay pending fines online and download invoices & payment receipts"
        actions={
          <PillSelect value={selectedMethod} onChange={(e) => setSelectedMethod(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
            {methods.map((m) => <option key={m.id} value={m.id}>Pay via {m.name}</option>)}
          </PillSelect>
        }
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}

      {fines.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-rose-800"><IndianRupee className="h-3.5 w-3.5" /> Pending Book Fines</h3>
          {fines.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded bg-white p-3 text-xs">
              <span className="capitalize">{f.fine_reason} fine — <strong>₹{f.amount}</strong></span>
              <button onClick={() => payFine(f)} className="rounded bg-indigo-600 px-3 py-1 font-semibold text-white">Pay Now</button>
            </div>
          ))}
        </div>
      )}

      {loading ? <LoadingState /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No payments yet.</td></tr>
              ) : payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">{p.paid_at?.slice(0, 10)}</td>
                  <td className="px-4 py-3 capitalize font-medium">{p.payment_for.replace("_", " ")}</td>
                  <td className="px-4 py-3">{p.payment_methods?.name}</td>
                  <td className="px-4 py-3 font-bold text-emerald-700">₹{p.amount}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => downloadReceipt(p)} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50">
                      <Printer className="h-3 w-3" /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
