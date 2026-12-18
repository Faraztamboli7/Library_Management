"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, IndianRupee, Printer, Check, Banknote, CreditCard, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { exportToPDF } from "@/lib/export";
import { logAudit } from "@/lib/audit";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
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
        try {
            await supabase.rpc("sync_overdue_book_fines", { p_branch_id: branchId, p_student_id: null });
        } catch {
            // Ignore if migration 025 has not been applied yet
        }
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
            await Promise.allSettled([
                form.student_id
                    ? triggerNotificationEvent({
                        eventType: "payment_received",
                        title: `Payment received (₹${Number(form.amount).toLocaleString("en-IN")})`,
                        message: `Payment for ${form.payment_for.replace(/_/g, " ")} (${txId}) recorded.`,
                        branchId,
                        studentId: form.student_id,
                        targetRoleCode: "student",
                    })
                    : Promise.resolve(),
                triggerNotificationEvent({
                    eventType: "payment_received",
                    title: `Branch payment collected – ₹${Number(form.amount).toLocaleString("en-IN")}`,
                    message: `${form.payment_for.replace(/_/g, " ")} (${txId}) collected at branch.`,
                    branchId,
                    targetRoleCode: "owner",
                }),
            ]);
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
            await triggerNotificationEvent({
                eventType: "fine_paid",
                title: `Book fine paid (₹${fine.amount})`,
                message: "Your pending book fine has been settled. Thank you!",
                branchId,
                studentId: fine.student_id,
                targetRoleCode: "student",
            });
        }
        loadData();
    };
    const downloadReceipt = (p) => {
        exportToPDF(`Payment Receipt - ${p.gateway_transaction_id ?? p.id.slice(0, 8)}`, `receipt_${p.id.slice(0, 8)}`, ["Receipt ID", "Student", "Purpose", "Method", "Amount (INR)", "Date"], [[p.gateway_transaction_id ?? p.id.slice(0, 8), p.students?.users?.full_name ?? "Student", p.payment_for, p.payment_methods?.name ?? "", p.amount, p.paid_at?.slice(0, 10)]]);
    };
    const paymentOptions = methods.filter((method) => method.is_online === (form.payment_mode === "online"));
    const choosePaymentMode = (payment_mode) => {
        const nextOptions = methods.filter((method) => method.is_online === (payment_mode === "online"));
        setForm((current) => ({
            ...current,
            payment_mode,
            payment_method_id: nextOptions.some((method) => String(method.id) === current.payment_method_id)
                ? current.payment_method_id
                : String(nextOptions[0]?.id ?? ""),
        }));
    };
    const today = new Date().toISOString().slice(0, 10);
    const todayTotal = payments.filter((p) => p.status === "completed" && p.paid_at?.slice(0, 10) === today).reduce((s, p) => s + Number(p.amount), 0);
    return (<div className="space-y-6">
      <PageHeader title="Branch Payment Collection" description="Collect cash & online fees, settle book fines, and print PDF receipts" actions={<button onClick={() => setShowCollect(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
            <Plus className="h-4 w-4"/> Collect Payment
          </button>}/>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <DashboardKpiCard title="Today's Collection" value={`₹${todayTotal.toLocaleString("en-IN")}`} subtitle="Completed payments today" icon={IndianRupee} tone="teal" />
        </div>
        <DashboardKpiCard title="Unpaid Book Fines" value={fines.length} subtitle="Pending collection" icon={IndianRupee} tone="rose" />
      </div>

      {fines.length > 0 && (<div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase text-rose-800">Pending Late Fines</h3>
          {fines.map((f) => (<div key={f.id} className="flex items-center justify-between rounded bg-white p-2.5 text-xs">
              <span>{f.students?.users?.full_name} ({f.students?.enrollment_no}) — ₹{f.amount}</span>
              <button onClick={() => payFine(f)} className="rounded bg-[#005F5B] px-3 py-1 font-semibold text-white">Collect Fine</button>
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

      <Modal open={showCollect} onClose={() => setShowCollect(false)} title="Collect Payment" maxWidth="max-w-2xl">
        <form onSubmit={collectPayment} className="space-y-5 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">Student</p>
            <p className="mt-1 text-xs text-slate-500">Choose who this payment is for.</p>
            <div className="mt-3 grid max-h-44 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {students.map((student) => {
                const selected = form.student_id === student.id;
                return <button key={student.id} type="button" aria-pressed={selected} onClick={() => setForm((current) => ({ ...current, student_id: student.id }))} className={`flex min-w-0 items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${selected ? "border-[#0B3D33] bg-[#E6F4F2] text-[#0B3D33] ring-1 ring-[#0B3D33]/20" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"}`}>
                  <span className="min-w-0"><span className="block truncate text-xs font-semibold">{student.users?.full_name ?? "Unnamed student"}</span><span className={`mt-0.5 block truncate text-[11px] ${selected ? "text-[#355E56]" : "text-slate-500"}`}>{student.enrollment_no}</span></span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#0B3D33]" />}
                </button>;
              })}
            </div>
            {!students.length && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">No students are available for this branch.</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="text-xs font-semibold uppercase tracking-wide text-slate-700">Payment category</legend>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[["membership", "Membership fee"], ["locker", "Locker charge"], ["book_rental", "Book rental"], ["book_fine", "Late fine"], ["other", "Other"]].map(([value, label]) => {
                  const selected = form.payment_for === value;
                  return <button key={value} type="button" aria-pressed={selected} onClick={() => setForm((current) => ({ ...current, payment_for: value }))} className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${selected ? "border-[#005F5B] bg-[#005F5B] text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}>{label}</button>;
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="payment-amount" className="text-xs font-semibold uppercase tracking-wide text-slate-700">Amount</label>
              <div className="mt-3 flex min-h-[148px] items-center rounded-xl border border-slate-200 bg-slate-50 px-4 transition-colors focus-within:border-[#005F5B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#005F5B]/10">
                <IndianRupee className="mr-2 h-5 w-5 shrink-0 text-slate-400" />
                <input id="payment-amount" type="number" required min="1" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm((current) => ({ ...current, amount: e.target.value }))} className="w-full border-0 bg-transparent text-2xl font-semibold text-slate-900 outline-none placeholder:text-slate-300 focus:ring-0" />
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Enter the amount received.</p>
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-700">Payment mode</legend>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[["offline", "Cash / Offline", "Record cash or an offline payment", Banknote], ["online", "UPI / Online", "Record a digital payment", Smartphone]].map(([value, label, description, Icon]) => {
                const selected = form.payment_mode === value;
                return <button key={value} type="button" aria-pressed={selected} onClick={() => choosePaymentMode(value)} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${selected ? "border-[#0B3D33] bg-[#E6F4F2] ring-1 ring-[#0B3D33]/20" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"}`}>
                  <span className={`rounded-lg p-2 ${selected ? "bg-[#0B3D33] text-white" : "bg-slate-100 text-slate-600"}`}><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-900">{label}</span><span className={`mt-0.5 block text-[11px] ${selected ? "text-[#355E56]" : "text-slate-500"}`}>{description}</span></span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#0B3D33]" />}
                </button>;
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-700">Payment method</legend>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {paymentOptions.map((method) => {
                const selected = form.payment_method_id === String(method.id);
                return <button key={method.id} type="button" aria-pressed={selected} onClick={() => setForm((current) => ({ ...current, payment_method_id: String(method.id) }))} className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${selected ? "border-[#005F5B] bg-[#005F5B] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}><CreditCard className="h-3.5 w-3.5" />{method.name}</button>;
              })}
            </div>
            {!paymentOptions.length && <p className="mt-2 text-xs text-rose-600">No payment methods are configured for this mode.</p>}
          </fieldset>

          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">Notes <span className="font-normal normal-case text-slate-400">(optional)</span>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm((current) => ({ ...current, notes: e.target.value }))} placeholder="Add a reference or short note" className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case text-slate-700 outline-none placeholder:text-slate-400 focus:border-[#005F5B] focus:ring-2 focus:ring-[#005F5B]/10" />
          </label>

          {formError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <button type="submit" disabled={!students.length || !paymentOptions.length} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#005F5B] py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#004A47] disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-4 w-4" /> Record payment & generate receipt</button>
        </form>
      </Modal>
    </div>);
}
