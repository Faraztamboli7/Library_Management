"use client";

import React, { useCallback, useEffect, useState } from "react";
import { IndianRupee, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { exportToPDF } from "@/lib/export";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";
import { createPaymentOrder } from "@/lib/razorpay-client";
import RazorpayScannerModal from "@/components/RazorpayScannerModal";
import PaymentSuccessModal from "@/components/PaymentSuccessModal";

export default function StudentPaymentsPage() {
  const { ctx } = useStudentContext();
  const [payments, setPayments] = useState([]);
  const [fines, setFines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingFineId, setPayingFineId] = useState(null);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    try {
      await supabase.rpc("sync_overdue_book_fines", { p_branch_id: null, p_student_id: ctx.studentId });
    } catch {
      // Ignore if migration 025 has not been applied yet
    }
    const [pRes, fRes] = await Promise.all([
      supabase.from("payments").select("*, payment_methods(name)").eq("student_id", ctx.studentId).order("paid_at", { ascending: false }),
      supabase.from("book_fines").select("*").eq("student_id", ctx.studentId).eq("status", "unpaid"),
    ]);
    setPayments(pRes.data ?? []);
    setFines(fRes.data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const payFine = async (fine) => {
    setMsg("");
    setPayingFineId(fine.id);
    try {
      const orderData = await createPaymentOrder({
        paymentFor: "book_fine",
        referenceId: fine.id,
      });
      setPendingOrder(orderData);
    } catch (err) {
      setMsg(err?.message || "Could not start payment.");
    } finally {
      setPayingFineId(null);
    }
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
        description="Pay pending book fines online via Razorpay UPI/QR or card, and download receipts."
      />

      {msg && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">{msg}</div>}

      {fines.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-rose-800"><IndianRupee className="h-3.5 w-3.5" /> Pending Book Fines</h3>
          {fines.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded bg-white p-3 text-xs">
              <span className="capitalize">{f.fine_reason} fine — <strong>₹{f.amount}</strong></span>
              <button onClick={() => payFine(f)} disabled={payingFineId === f.id} className="rounded bg-[#0B3D33] px-3 py-1.5 font-semibold text-white hover:bg-[#125548] disabled:opacity-50">
                {payingFineId === f.id ? "Opening Razorpay..." : `Pay ₹${f.amount}`}
              </button>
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
                    {p.status === "completed" ? (
                      <button onClick={() => downloadReceipt(p)} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50">
                        <Printer className="h-3 w-3" /> Print Receipt
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Pending</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <RazorpayScannerModal
        orderData={pendingOrder}
        onClose={() => setPendingOrder(null)}
        onPaid={async (confirmedReceipt) => {
          setPendingOrder(null);
          setReceipt(confirmedReceipt);
          await loadData();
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
