"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, IndianRupee, TrendingDown, TrendingUp, FileSpreadsheet, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { exportToExcel, exportToPDF } from "@/lib/export";
import { PageHeader, StatusBadge, Modal, LoadingState, StyledDropdown, PillSelect } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";

export default function FinancePage() {
    const [tab, setTab] = useState("payments");
    const [payments, setPayments] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [refunds, setRefunds] = useState([]);
    const [fines, setFines] = useState([]);
    const [branches, setBranches] = useState([]);
    const [students, setStudents] = useState([]);
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [branchFilter, setBranchFilter] = useState("all");
    const [showPayModal, setShowPayModal] = useState(false);
    const [showExpModal, setShowExpModal] = useState(false);
    const [payForm, setPayForm] = useState({ branch_id: "", student_id: "", payment_method_id: "", payment_for: "membership", amount: "", payment_mode: "online", notes: "" });
    const [expForm, setExpForm] = useState({ branch_id: "", category: "rent", title: "", amount: "", expense_date: new Date().toISOString().slice(0, 10) });
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [payRes, expRes, txRes, refRes, fineRes, brRes, stuRes, pmRes] = await Promise.all([
            supabase.from("payments").select("*, branches(code), students(enrollment_no, users(full_name)), payment_methods(name)").order("paid_at", { ascending: false }),
            supabase.from("expenses").select("*, branches(code)").order("expense_date", { ascending: false }),
            supabase.from("transactions").select("*, branches(code)").order("transaction_date", { ascending: false }).limit(50),
            supabase.from("refunds").select("*, branches(code), students(enrollment_no, users(full_name))").order("created_at", { ascending: false }),
            supabase.from("book_fines").select("*, branches(code), students(enrollment_no, users(full_name))").eq("status", "unpaid"),
            supabase.from("branches").select("id, code, name").is("deleted_at", null),
            supabase.from("students").select("id, enrollment_no, branch_id, users(full_name)").is("deleted_at", null),
            supabase.from("payment_methods").select("*").eq("is_active", true),
        ]);
        setPayments(payRes.data ?? []);
        setExpenses(expRes.data ?? []);
        setTransactions(txRes.data ?? []);
        setRefunds(refRes.data ?? []);
        setFines(fineRes.data ?? []);
        const brs = brRes.data ?? [];
        setBranches(brs);
        setStudents(stuRes.data ?? []);
        const pms = pmRes.data ?? [];
        setMethods(pms);
        if (brs.length > 0 && !payForm.branch_id) {
            setPayForm((f) => ({ ...f, branch_id: brs[0].id, payment_method_id: String(pms[0]?.id ?? "") }));
            setExpForm((f) => ({ ...f, branch_id: brs[0].id }));
        }
        setLoading(false);
    }, [payForm.branch_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const addPayment = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const { data: created } = await supabase
            .from("payments")
            .insert({
            branch_id: payForm.branch_id,
            student_id: payForm.student_id || null,
            payment_method_id: Number(payForm.payment_method_id),
            payment_for: payForm.payment_for,
            amount: Number(payForm.amount),
            payment_mode: payForm.payment_mode,
            status: "completed",
            notes: payForm.notes,
        })
            .select()
            .single();
        if (created) {
            await supabase.from("transactions").insert({
                branch_id: payForm.branch_id,
                payment_id: created.id,
                transaction_type: "credit",
                amount: Number(payForm.amount),
                description: `Payment (${payForm.payment_for}) ${payForm.notes ? `- ${payForm.notes}` : ""}`,
            });
            await logAudit({ branchId: payForm.branch_id, action: "INSERT", tableName: "payments", recordId: created.id });
        }
        setShowPayModal(false);
        loadData();
    };
    const addExpense = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const { data: created } = await supabase
            .from("expenses")
            .insert({
            branch_id: expForm.branch_id,
            category: expForm.category,
            title: expForm.title,
            amount: Number(expForm.amount),
            expense_date: expForm.expense_date,
        })
            .select()
            .single();
        if (created) {
            await supabase.from("transactions").insert({
                branch_id: expForm.branch_id,
                expense_id: created.id,
                transaction_type: "debit",
                amount: Number(expForm.amount),
                description: `Expense (${expForm.category}): ${expForm.title}`,
            });
            await logAudit({ branchId: expForm.branch_id, action: "INSERT", tableName: "expenses", recordId: created.id });
        }
        setShowExpModal(false);
        loadData();
    };
    const fPayments = payments.filter((p) => branchFilter === "all" || p.branch_id === branchFilter);
    const fExpenses = expenses.filter((e) => branchFilter === "all" || e.branch_id === branchFilter);
    const totalIncome = fPayments.filter((p) => p.status === "completed").reduce((s, p) => s + Number(p.amount), 0);
    const totalExp = fExpenses.reduce((s, e) => s + Number(e.amount), 0);
    const netProfit = totalIncome - totalExp;
    const handleExport = (type) => {
        const headers = ["Date", "Branch", "Type", "Category / Purpose", "Amount (INR)"];
        const rows = [
            ...fPayments.map((p) => [p.paid_at?.slice(0, 10), p.branches?.code, "Income", p.payment_for, Number(p.amount)]),
            ...fExpenses.map((e) => [e.expense_date, e.branches?.code, "Expense", `${e.category}: ${e.title}`, -Number(e.amount)]),
        ];
        if (type === "pdf")
            exportToPDF("Financial Statement", "financial_report", headers, rows);
        else
            exportToExcel("financial_report", "Finance", headers, rows);
    };
    return (<div className="finance-management-page space-y-5">
      <PageHeader title="Finance & Accounts" dashboardStyle actions={<div className="flex flex-wrap gap-2">
            <button onClick={() => handleExport("excel")} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0b6b57]"/> Excel
            </button>
            <button onClick={() => handleExport("pdf")} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <FileText className="h-3.5 w-3.5 text-[#0b6b57]"/> PDF
            </button>
            <button onClick={() => setShowExpModal(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50">
              <Plus className="h-3.5 w-3.5"/> Record Expense
            </button>
            <button onClick={() => setShowPayModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b3d33] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <Plus className="h-3.5 w-3.5"/> Record Payment
            </button>
          </div>}/>

      <div className="grid max-w-[1040px] grid-cols-1 gap-3 sm:grid-cols-3">
        <DashboardKpiCard title="Total Income" value={`₹${totalIncome.toLocaleString("en-IN")}`} subtitle="Recorded revenue" icon={IndianRupee} tone="teal" />
        <DashboardKpiCard title="Total Expenses" value={`₹${totalExp.toLocaleString("en-IN")}`} subtitle="Recorded expenses" icon={TrendingDown} tone="amber" />
        <DashboardKpiCard title="Net Profit" value={`₹${netProfit.toLocaleString("en-IN")}`} subtitle="Income after expenses" icon={TrendingUp} tone="mint" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-[#dce8e4] bg-white p-1 shadow-[0_3px_14px_rgba(27,65,58,0.045)]" role="tablist" aria-label="Finance records">
          {["payments", "expenses", "transactions", "pending", "refunds"].map((t) => (<button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold capitalize transition-colors ${tab === t ? "bg-[#0b3d33] text-white shadow-sm" : "text-[#526b65] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"}`}>
              {t === "pending" ? "Pending Fines" : t}
            </button>))}
        </div>
        <StyledDropdown
          label="Filter by branch"
          value={branchFilter}
          onChange={setBranchFilter}
          className="w-full sm:w-[250px]"
          options={[
            { value: "all", label: "All Branches" },
            ...branches.map((branch) => ({ value: branch.id, label: `${branch.code} — ${branch.name}` })),
          ]}
        />
      </div>

      {loading ? (<LoadingState />) : tab === "payments" ? (<div className="finance-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fPayments.map((p) => (              <tr key={p.id}>
                  <td className="px-4 py-3">{p.paid_at?.slice(0, 10)}</td>
                  <td className="px-4 py-3 font-medium">{p.branches?.code}</td>
                  <td className="px-4 py-3">{p.students?.users?.full_name ?? "—"}</td>
                  <td className="px-4 py-3 capitalize">{p.payment_for.replace("_", " ")}</td>
                  <td className="px-4 py-3">{p.payment_methods?.name} ({p.payment_mode})</td>
                  <td className="px-4 py-3 font-bold text-emerald-700">₹{Number(p.amount).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.status}/></td>
                </tr>))}
            </tbody>
          </table>
        </div>) : tab === "expenses" ? (<div className="finance-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fExpenses.map((e) => (<tr key={e.id}>
                  <td className="px-4 py-3">{e.expense_date}</td>
                  <td className="px-4 py-3 font-medium">{e.branches?.code}</td>
                  <td className="px-4 py-3 capitalize">{e.category}</td>
                  <td className="px-4 py-3 font-semibold">{e.title}</td>
                  <td className="px-4 py-3 font-bold text-rose-700">₹{Number(e.amount).toLocaleString("en-IN")}</td>
                </tr>))}
            </tbody>
          </table>
        </div>) : tab === "transactions" ? (<div className="finance-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (<tr key={t.id}>
                  <td className="px-4 py-3">{t.transaction_date?.slice(0, 10)}</td>
                  <td className="px-4 py-3">{t.branches?.code}</td>
                  <td className="px-4 py-3 uppercase font-bold">{t.transaction_type}</td>
                  <td className="px-4 py-3">{t.description}</td>
                  <td className={`px-4 py-3 font-bold ${t.transaction_type === "credit" ? "text-emerald-700" : "text-rose-700"}`}>
                    {t.transaction_type === "credit" ? "+" : "-"}₹{Number(t.amount).toLocaleString("en-IN")}
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>) : tab === "pending" ? (<div className="finance-list rounded-2xl border border-[#dce8e4] bg-white p-4 text-xs shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          {fines.length === 0 ? <p className="text-slate-400">No unpaid fines.</p> : fines.map((f) => (<div key={f.id} className="flex justify-between border-b border-slate-100 py-2">
              <span>{f.students?.users?.full_name} ({f.branches?.code}) — {f.fine_reason}</span>
              <strong className="text-rose-700">₹{f.amount}</strong>
            </div>))}
        </div>) : (<div className="finance-list rounded-2xl border border-[#dce8e4] bg-white p-4 text-xs shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          {refunds.length === 0 ? <p className="text-slate-400">No refunds recorded.</p> : refunds.map((r) => (<div key={r.id} className="flex justify-between border-b border-slate-100 py-2">
              <span>{r.students?.users?.full_name} — {r.reason}</span>
              <StatusBadge status={r.status}/>
            </div>))}
        </div>)}

      {/* Record Payment Modal */}
      <Modal open={showPayModal} onClose={() => setShowPayModal(false)} title="Record Payment" maxWidth="max-w-md" className="finance-modal">
        <form onSubmit={addPayment} className="finance-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <PillSelect required value={payForm.branch_id} onChange={(e) => setPayForm({ ...payForm, branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </PillSelect>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Student (Optional)</label>
            <PillSelect value={payForm.student_id} onChange={(e) => setPayForm({ ...payForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Student...</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
            </PillSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Purpose *</label>
              <PillSelect value={payForm.payment_for} onChange={(e) => setPayForm({ ...payForm, payment_for: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="membership">Membership Fee</option>
                <option value="seat">Seat Charge</option>
                <option value="locker">Locker Charge</option>
                <option value="book_sale">Book Sale</option>
                <option value="book_rental">Book Rental</option>
                <option value="book_fine">Late Fine</option>
                <option value="other">Other Income</option>
              </PillSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Amount (₹) *</label>
              <input type="number" required min="1" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Method</label>
              <PillSelect value={payForm.payment_method_id} onChange={(e) => setPayForm({ ...payForm, payment_method_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </PillSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mode</label>
              <PillSelect value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </PillSelect>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Notes</label>
            <input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowPayModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Save Payment</button>
          </div>
        </form>
      </Modal>

      {/* Record Expense Modal */}
      <Modal open={showExpModal} onClose={() => setShowExpModal(false)} title="Record Expense" maxWidth="max-w-md" className="finance-modal">
        <form onSubmit={addExpense} className="finance-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <PillSelect required value={expForm.branch_id} onChange={(e) => setExpForm({ ...expForm, branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </PillSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <PillSelect value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="rent">Rent</option>
                <option value="electricity">Electricity</option>
                <option value="wifi">Wi-Fi</option>
                <option value="maintenance">Maintenance</option>
                <option value="books">Book Purchases</option>
                <option value="salary">Staff Salary</option>
                <option value="misc">Other</option>
              </PillSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Amount (₹) *</label>
              <input type="number" required min="1" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Title / Description *</label>
            <input required placeholder="e.g. December Hall Rent" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Expense Date</label>
            <input type="date" required value={expForm.expense_date} onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowExpModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>);
}
