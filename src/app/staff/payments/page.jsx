"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, IndianRupee, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { exportToPDF } from "@/lib/export";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatCard, StatusBadge, Modal, LoadingState, PillSelect } from "@/components/ui";
export default function StaffPaymentsPage() {
    const { branchId, ctx } = useStaffContext();
    const [payments, setPayments] = useState([]);
    const [fines, setFines] = useState([]);
    const [students, setStudents] = useState([]);
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showCollect, setShowCollect] = useState(false);
    const [formError, setFormError] = useState("");
    const [form, setForm] = useState({
        student_id: "",
        payment_for: "membership",
        amount: "",
        payment_method_id: "",
        payment_mode: "offline",
        notes: "",
    });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [pRes, fRes, sRes, mRes] = await Promise.all([
            supabase.from("payments").select("*, students(enrollment_no, users(full_name)), payment_methods(name)").eq("branch_id", branchId).order("paid_at", { ascending: false }),
            supabase.from("book_fines").select("*, students(enrollment_no, users(full_name))").eq("branch_id", branchId).eq("status", "unpaid"),
            supabase.from("students").select("id, enrollment_no, users(full_name)").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("payment_methods").select("*").eq("is_active", true),
        ]);
        setPayments(pRes.data ?? []);
        setFines(fRes.data ?? []);
        setStudents(sRes.data ?? []);
        const pms = mRes.data ?? [];
        setMethods(pms);
        if (pms.length > 0 && !form.payment_method_id)
            setForm((f) => ({ ...f, payment_method_id: String(pms[0].id) }));
        setLoading(false);
    }, [branchId, form.payment_method_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const collectPayment = async (e) => {
        e.preventDefault();
        setFormError("");
        if (!form.student_id || !form.payment_method_id || Number(form.amount) <= 0) {
            setFormError("Select a student, payment method, and enter a positive amount.");
            return;
        }
        const supabase = createClient();
        const txId = `TXN-${Date.now()}`;
        const { data: created, error: paymentError } = await supabase
            .from("payments")
            .insert({
            branch_id: branchId,
            student_id: form.student_id || null,
            payment_method_id: Number(form.payment_method_id),
            payment_for: form.payment_for,
            amount: Number(form.amount),
            payment_mode: form.payment_mode,
            gateway_transaction_id: txId,
            status: "completed",
            collected_by: ctx?.userId,
            notes: form.notes,
        })
            .select()
            .single();
        if (paymentError || !created) {
            setFormError(paymentError?.message ?? "Could not record payment.");
            return;
        }
        if (created) {
            const { error: transactionError } = await supabase.from("transactions").insert({
                branch_id: branchId,
                payment_id: created.id,
                transaction_type: "credit",
                amount: Number(form.amount),
                description: `Collected ${form.payment_for} (${txId})`,
            });
            if (transactionError) {
                setFormError(transactionError.message);
                return;
            }
            await logAudit({ branchId, action: "INSERT", tableName: "payments", recordId: created.id });
        }
        setShowCollect(false);
        loadData();
    };
    const payFine = async (fine) => {
        const supabase = createClient();
        const cash = methods.find((m) => m.code === "cash") ?? methods[0];
        if (!cash) return;
        const { data: p, error: paymentError } = await supabase
            .from("payments")
            .insert({
            branch_id: branchId,
            student_id: fine.student_id,
            payment_method_id: cash.id,
            payment_for: "book_fine",
            reference_id: fine.id,
            amount: fine.amount,
            payment_mode: "offline",
            gateway_transaction_id: `FINE-${Date.now()}`,
            status: "completed",
            collected_by: ctx?.userId,
        })
            .select()
            .single();
        if (paymentError || !p) return;
        if (p) {
            await supabase.from("book_fines").update({ status: "paid", payment_id: p.id }).eq("id", fine.id);
        }
        loadData();
    };
    const downloadReceipt = (p) => {
        exportToPDF(`Payment Receipt - ${p.gateway_transaction_id ?? p.id.slice(0, 8)}`, `receipt_${p.id.slice(0, 8)}`, ["Receipt ID", "Student", "Purpose", "Method", "Amount (INR)", "Date"], [[p.gateway_transaction_id ?? p.id.slice(0, 8), p.students?.users?.full_name ?? "Student", p.payment_for, p.payment_methods?.name ?? "", p.amount, p.paid_at?.slice(0, 10)]]);
    };
    const today = new Date().toISOString().slice(0, 10);
    const todayTotal = payments.filter((p) => p.status === "completed" && p.paid_at?.slice(0, 10) === today).reduce((s, p) => s + Number(p.amount), 0);
    return (<div className="space-y-6">
      <PageHeader title="Branch Payment Collection" description="Collect cash & online fees, settle book fines, and print PDF receipts" actions={<button onClick={() => setShowCollect(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#01526D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#013F55]">
            <Plus className="h-4 w-4"/> Collect Payment
          </button>}/>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard title="Today's Collection" value={`₹${todayTotal.toLocaleString("en-IN")}`} icon={IndianRupee} color="emerald"/>
        <StatCard title="Unpaid Book Fines" value={fines.length} icon={IndianRupee} color="rose"/>
      </div>

      {fines.length > 0 && (<div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase text-rose-800">Pending Late Fines</h3>
          {fines.map((f) => (<div key={f.id} className="flex items-center justify-between rounded bg-white p-2.5 text-xs">
              <span>{f.students?.users?.full_name} ({f.students?.enrollment_no}) — ₹{f.amount}</span>
              <button onClick={() => payFine(f)} className="rounded bg-[#01526D] px-3 py-1 font-semibold text-white">Collect Fine</button>
            </div>))}
        </div>)}

      {loading ? <LoadingState /> : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (<tr key={p.id}>
                  <td className="px-4 py-3">{p.paid_at?.slice(0, 10)}</td>
                  <td className="px-4 py-3 font-semibold">{p.students?.users?.full_name ?? "—"}</td>
                  <td className="px-4 py-3 capitalize">{p.payment_for.replace("_", " ")}</td>
                  <td className="px-4 py-3">{p.payment_methods?.name}</td>
                  <td className="px-4 py-3 font-bold text-emerald-700">₹{p.amount}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.status}/></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => downloadReceipt(p)} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50">
                      <Printer className="h-3 w-3"/> Receipt
                    </button>
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      <Modal open={showCollect} onClose={() => setShowCollect(false)} title="Collect Payment" maxWidth="max-w-md">
        <form onSubmit={collectPayment} className="space-y-3 text-sm">
          {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <PillSelect required value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Student...</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
          </PillSelect>
          <div className="grid grid-cols-2 gap-3">
            <PillSelect value={form.payment_for} onChange={(e) => setForm({ ...form, payment_for: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="membership">Membership Fee</option>
              <option value="locker">Locker Charge</option>
              <option value="book_rental">Book Rental</option>
              <option value="book_fine">Late Fine</option>
              <option value="other">Other</option>
            </PillSelect>
            <input type="number" required min="1" placeholder="Amount (₹)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PillSelect value={form.payment_method_id} onChange={(e) => setForm({ ...form, payment_method_id: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </PillSelect>
            <PillSelect value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="offline">Cash / Offline</option>
              <option value="online">UPI / Online</option>
            </PillSelect>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#01526D] py-2 text-xs font-semibold text-white">Record & Generate Receipt</button>
        </form>
      </Modal>
    </div>);
}
