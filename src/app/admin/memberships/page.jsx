"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, CreditCard, RefreshCw, Power, Edit2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, StyledDropdown } from "@/components/ui";
const TABLE_HEAD = "bg-[#e2f1ec] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0B3D33]";
const TABLE_CELL = "px-4 py-3.5";

export default function MembershipsPage() {
    const [tab, setTab] = useState("plans");
    const [plans, setPlans] = useState([]);
    const [memberships, setMemberships] = useState([]);
    const [history, setHistory] = useState([]);
    const [students, setStudents] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [showPlanModal, setShowPlanModal] = useState(false);
    const [editingPlan, setEditingPlan] = useState(null);
    const [planForm, setPlanForm] = useState({
        name: "",
        branch_id: "",
        plan_type: "combined",
        duration_days: "30",
        price: "1500",
        is_customizable: false,
        book_limit: "3",
        loan_days: "14",
        study_hall_access: "Yes",
    });
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [assignForm, setAssignForm] = useState({
        student_id: "",
        plan_id: "",
        start_date: new Date().toISOString().slice(0, 10),
        custom_price: "",
    });
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [plRes, memRes, histRes, stuRes, brRes] = await Promise.all([
            supabase.from("membership_plans").select("*, branches(code), membership_features(*)").is("deleted_at", null).order("price"),
            supabase.from("memberships").select("*, students(enrollment_no, users(full_name, phone)), branches(code), membership_plans(name, duration_days, price)").order("end_date", { ascending: true }),
            supabase.from("membership_history").select("*, memberships(students(enrollment_no, users(full_name))), branches(code)").order("created_at", { ascending: false }).limit(30),
            supabase.from("students").select("id, enrollment_no, branch_id, users(full_name)").is("deleted_at", null).eq("status", "approved"),
            supabase.from("branches").select("id, code, name").is("deleted_at", null),
        ]);
        setPlans(plRes.data ?? []);
        setMemberships(memRes.data ?? []);
        setHistory(histRes.data ?? []);
        setStudents(stuRes.data ?? []);
        setBranches(brRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const openCreatePlan = () => {
        setEditingPlan(null);
        setPlanForm({
            name: "",
            branch_id: "",
            plan_type: "combined",
            duration_days: "30",
            price: "1500",
            is_customizable: false,
            book_limit: "3",
            loan_days: "14",
            study_hall_access: "Yes",
        });
        setShowPlanModal(true);
    };
    const openEditPlan = (p) => {
        setEditingPlan(p);
        const featMap = {};
        (p.membership_features ?? []).forEach((f) => {
            featMap[f.feature_key] = f.feature_value;
        });
        setPlanForm({
            name: p.name,
            branch_id: p.branch_id ?? "",
            plan_type: p.plan_type,
            duration_days: String(p.duration_days),
            price: String(p.price),
            is_customizable: p.is_customizable,
            book_limit: featMap.book_limit ?? "3",
            loan_days: featMap.loan_days ?? "14",
            study_hall_access: featMap.study_hall_access ?? "Yes",
        });
        setShowPlanModal(true);
    };
    const savePlan = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const payload = {
            name: planForm.name,
            branch_id: planForm.branch_id || null,
            plan_type: planForm.plan_type,
            duration_days: Number(planForm.duration_days),
            price: Number(planForm.price),
            is_customizable: planForm.is_customizable,
        };
        let planId = editingPlan?.id;
        if (editingPlan) {
            await supabase.from("membership_plans").update(payload).eq("id", editingPlan.id);
            await logAudit({ action: "UPDATE", tableName: "membership_plans", recordId: editingPlan.id, newValues: payload });
        }
        else {
            const { data } = await supabase.from("membership_plans").insert(payload).select().single();
            planId = data?.id;
            if (planId) {
                await logAudit({ action: "INSERT", tableName: "membership_plans", recordId: planId, newValues: payload });
            }
        }
        if (planId) {
            const features = [
                { plan_id: planId, feature_key: "book_limit", feature_label: "Book Borrowing Limit", feature_value: planForm.book_limit },
                { plan_id: planId, feature_key: "loan_days", feature_label: "Borrowing Duration (Days)", feature_value: planForm.loan_days },
                { plan_id: planId, feature_key: "study_hall_access", feature_label: "Study Hall Access", feature_value: planForm.study_hall_access },
            ];
            for (const f of features) {
                await supabase.from("membership_features").upsert(f, { onConflict: "plan_id,feature_key" });
            }
        }
        setShowPlanModal(false);
        loadData();
    };
    const togglePlanActive = async (p) => {
        const supabase = createClient();
        await supabase.from("membership_plans").update({ is_active: !p.is_active }).eq("id", p.id);
        loadData();
    };
    const assignMembership = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const stu = students.find((s) => s.id === assignForm.student_id);
        const plan = plans.find((p) => p.id === assignForm.plan_id);
        if (!stu || !plan)
            return;
        const start = new Date(assignForm.start_date);
        const end = new Date(start);
        end.setDate(end.getDate() + Number(plan.duration_days));
        const endStr = end.toISOString().slice(0, 10);
        const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
        const { data: created } = await supabase
            .from("memberships")
            .insert({
            student_id: stu.id,
            branch_id: stu.branch_id,
            plan_id: plan.id,
            start_date: assignForm.start_date,
            end_date: endStr,
            custom_price: assignForm.custom_price ? Number(assignForm.custom_price) : null,
            status: "active",
            approved_by: ownerRow?.id,
        })
            .select()
            .single();
        if (created) {
            await supabase.from("membership_history").insert({
                membership_id: created.id,
                branch_id: stu.branch_id,
                action_type: "created",
                new_end_date: endStr,
                renewal_amount: assignForm.custom_price ? Number(assignForm.custom_price) : plan.price,
                performed_by: ownerRow?.id,
                notes: `Assigned ${plan.name}`,
            });
            await logAudit({ branchId: stu.branch_id, action: "INSERT", tableName: "memberships", recordId: created.id });
        }
        setShowAssignModal(false);
        loadData();
    };
    const renewMembership = async (m) => {
        const supabase = createClient();
        const days = m.membership_plans?.duration_days ?? 30;
        const baseDate = new Date(m.end_date) > new Date() ? new Date(m.end_date) : new Date();
        baseDate.setDate(baseDate.getDate() + days);
        const newEnd = baseDate.toISOString().slice(0, 10);
        const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
        await supabase.from("memberships").update({ end_date: newEnd, status: "active" }).eq("id", m.id);
        await supabase.from("membership_history").insert({
            membership_id: m.id,
            branch_id: m.branch_id,
            action_type: "renewed",
            previous_end_date: m.end_date,
            new_end_date: newEnd,
            renewal_amount: m.custom_price ?? m.membership_plans?.price ?? 0,
            performed_by: ownerRow?.id,
            notes: `Renewed for ${days} days`,
        });
        await logAudit({ branchId: m.branch_id, action: "UPDATE", tableName: "memberships", recordId: m.id, newValues: { new_end_date: newEnd } });
        loadData();
    };
    const filteredMemberships = memberships.filter((m) => statusFilter === "all" || m.status === statusFilter);
    return (<div className="membership-management-page space-y-5">
      <PageHeader title="Membership Management" dashboardStyle actions={<div className="flex flex-wrap gap-2">
            <button onClick={() => setShowAssignModal(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <CreditCard className="h-4 w-4"/> Assign Membership
            </button>
            <button onClick={openCreatePlan} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b3d33] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <Plus className="h-4 w-4"/> Create Plan
            </button>
          </div>}/>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-[#dce8e4] bg-white p-1 shadow-[0_3px_14px_rgba(27,65,58,0.045)]" role="tablist" aria-label="Membership sections">
          {["plans", "subscriptions", "history"].map((t) => (<button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`shrink-0 rounded-lg px-3.5 py-2.5 text-xs font-semibold capitalize transition-colors ${tab === t ? "bg-[#0b3d33] text-white shadow-sm" : "text-[#526b65] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"}`}>
              {t === "subscriptions" ? "Student Memberships" : t === "plans" ? "Membership Plans" : "Renewal History"}
            </button>))}
        </div>
        {tab === "subscriptions" && (<StyledDropdown
          label="Filter memberships by status"
          value={statusFilter}
          onChange={setStatusFilter}
          className="w-full sm:w-44"
          options={[
            { value: "all", label: "All Statuses" },
            { value: "active", label: "Active" },
            { value: "expired", label: "Expired" },
            { value: "frozen", label: "Frozen" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />)}
      </div>

      {loading ? (<LoadingState />) : tab === "plans" ? (<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {plans.map((p) => {
            const tierLabel = p.plan_type === "mpsc_premium"
              ? "Premium Tier"
              : p.plan_type === "study_hall_only"
                ? "Study Hall"
                : "Library";
            return (
              <div key={p.id} className="group flex max-w-[440px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#0B3D33]/50 hover:shadow-lg">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      p.plan_type === "mpsc_premium"
                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                        : "bg-[#E6F4F2] text-[#0B3D33]"
                    }`}>
                      {p.plan_type === "mpsc_premium" && <span aria-hidden="true">✦</span>}
                      {tierLabel}
                    </span>
                    {p.is_active ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">Active</span>
                    ) : (
                      <StatusBadge status="inactive"/>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] font-semibold uppercase text-[#0b6b57]">
                    {p.branches?.code ?? "All Branches"} · {p.plan_type.replace(/_/g, " ")}
                  </p>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900">{p.name}</h3>
                  <p className="mt-2 text-2xl font-bold text-[#0B3D33]">
                    ₹{Number(p.price).toLocaleString("en-IN")} <span className="text-xs font-normal text-slate-500">/ {p.duration_days} days</span>
                  </p>
                  <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    {(p.membership_features ?? []).length === 0 ? (
                      <li className="text-slate-400">Standard membership access</li>
                    ) : (p.membership_features ?? []).map((f) => (
                      <li key={f.id} className="flex items-center gap-1.5">
                        <span className="h-3.5 w-3.5 shrink-0 text-emerald-600">✓</span>
                        <span>{f.feature_label}: <strong>{f.feature_value}</strong></span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button onClick={() => openEditPlan(p)} title="Edit plan" className="rounded-lg border border-[#d5e2dd] p-1.5 text-[#0b3d33] transition hover:bg-[#f3f8f6]"><Edit2 className="h-3.5 w-3.5"/></button>
                  <button onClick={() => togglePlanActive(p)} title={p.is_active ? "Deactivate plan" : "Activate plan"} className="rounded-lg border border-[#d5e2dd] p-1.5 text-[#0b3d33] transition hover:bg-[#f3f8f6]"><Power className="h-3.5 w-3.5"/></button>
                </div>
              </div>
            );
          })}
        </div>) : tab === "history" ? (history.length === 0 ? (<EmptyState title="No membership history yet"/>) : (<div className="overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
            <table className="min-w-full divide-y divide-[#e9f0ed] text-left text-sm">
              <thead className={TABLE_HEAD}>
                <tr>
                  <th className={TABLE_CELL}>Student</th>
                  <th className={TABLE_CELL}>Action</th>
                  <th className={TABLE_CELL}>End Date Change</th>
                  <th className={TABLE_CELL}>Amount</th>
                  <th className={TABLE_CELL}>Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9f0ed] text-xs">
                {history.map((h) => (<tr key={h.id} className="transition-colors hover:bg-[#f5faf8]">
                    <td className={`${TABLE_CELL} font-semibold text-slate-800`}>{h.memberships?.students?.users?.full_name} ({h.branches?.code})</td>
                    <td className={TABLE_CELL}><StatusBadge status={h.action_type}/></td>
                    <td className={TABLE_CELL}>{h.previous_end_date ?? "—"} → {h.new_end_date ?? "—"}</td>
                    <td className={`${TABLE_CELL} font-semibold`}>₹{Number(h.renewal_amount ?? 0).toLocaleString("en-IN")}</td>
                    <td className={`${TABLE_CELL} text-slate-500`}>{h.notes}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>)) : filteredMemberships.length === 0 ? (<EmptyState title="No memberships found"/>) : (<div className="overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <table className="min-w-full divide-y divide-[#e9f0ed] text-left text-sm">
            <thead className={TABLE_HEAD}>
              <tr>
                <th className={TABLE_CELL}>Student</th>
                <th className={TABLE_CELL}>Branch</th>
                <th className={TABLE_CELL}>Plan</th>
                <th className={TABLE_CELL}>Validity</th>
                <th className={TABLE_CELL}>Status</th>
                <th className={`${TABLE_CELL} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e9f0ed]">
              {filteredMemberships.map((m) => (<tr key={m.id} className="transition-colors hover:bg-[#f5faf8]">
                  <td className={TABLE_CELL}>
                    <p className="font-semibold text-slate-900">{m.students?.users?.full_name}</p>
                    <p className="text-xs text-slate-500">{m.students?.enrollment_no}</p>
                  </td>
                  <td className={`${TABLE_CELL} text-xs font-medium`}>{m.branches?.code}</td>
                  <td className={`${TABLE_CELL} text-xs`}>{m.membership_plans?.name}</td>
                  <td className={`${TABLE_CELL} text-xs`}>{m.start_date} → <strong>{m.end_date}</strong></td>
                  <td className={TABLE_CELL}><StatusBadge status={m.status}/></td>
                  <td className={`${TABLE_CELL} text-right`}>
                    <button onClick={() => renewMembership(m)} className="inline-flex items-center gap-1 rounded-lg bg-[#0b3d33] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#125548]">
                      <RefreshCw className="h-3.5 w-3.5"/> Renew
                    </button>
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      {/* Plan Modal */}
      <Modal open={showPlanModal} onClose={() => setShowPlanModal(false)} title={editingPlan ? "Edit Membership Plan" : "Create Membership Plan"} className="membership-modal">
        <form onSubmit={savePlan} className="membership-plan-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Plan Name *</label>
            <input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Plan Type</label>
              <StyledDropdown
                label="Plan Type"
                value={planForm.plan_type}
                onChange={(value) => setPlanForm({ ...planForm, plan_type: value })}
                className="w-full"
                options={[
                  { value: "library_only", label: "Library Only" },
                  { value: "study_hall_only", label: "Study Hall Only" },
                  { value: "combined", label: "Combined" },
                  { value: "mpsc_premium", label: "MPSC Premium" },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Scope</label>
              <StyledDropdown
                label="Branch Scope"
                value={planForm.branch_id}
                onChange={(value) => setPlanForm({ ...planForm, branch_id: value })}
                className="w-full"
                options={[
                  { value: "", label: "All Branches" },
                  ...branches.map((branch) => ({ value: branch.id, label: branch.code })),
                ]}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Duration (Days)</label>
              <StyledDropdown
                label="Duration (Days)"
                value={planForm.duration_days}
                onChange={(value) => setPlanForm({ ...planForm, duration_days: value })}
                className="w-full"
                options={[
                  { value: "30", label: "30 Days (Monthly)" },
                  { value: "90", label: "90 Days (Quarterly)" },
                  { value: "180", label: "180 Days (Half-Yearly)" },
                  { value: "365", label: "365 Days (Yearly)" },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Fee (₹) *</label>
              <input type="number" required value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Book Limit</label>
              <input value={planForm.book_limit} onChange={(e) => setPlanForm({ ...planForm, book_limit: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Borrowing Days</label>
              <input value={planForm.loan_days} onChange={(e) => setPlanForm({ ...planForm, loan_days: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Study Hall</label>
              <input value={planForm.study_hall_access} onChange={(e) => setPlanForm({ ...planForm, study_hall_access: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={planForm.is_customizable} onChange={(e) => setPlanForm({ ...planForm, is_customizable: e.target.checked })}/>
            Allow Custom Pricing / Features
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowPlanModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Save Plan</button>
          </div>
        </form>
      </Modal>

      {/* Assign Membership Modal */}
      <Modal open={showAssignModal} onClose={() => setShowAssignModal(false)} title="Assign Membership to Student" maxWidth="max-w-md" className="membership-modal">
        <form onSubmit={assignMembership} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Approved Student *</label>
            <select required value={assignForm.student_id} onChange={(e) => setAssignForm({ ...assignForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Student...</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Membership Plan *</label>
            <select required value={assignForm.plan_id} onChange={(e) => setAssignForm({ ...assignForm, plan_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Plan...</option>
              {plans.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name} — ₹{p.price}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Start Date</label>
              <input type="date" required value={assignForm.start_date} onChange={(e) => setAssignForm({ ...assignForm, start_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Custom Price (Optional)</label>
              <input type="number" placeholder="Leave blank for plan fee" value={assignForm.custom_price} onChange={(e) => setAssignForm({ ...assignForm, custom_price: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAssignModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Assign Membership</button>
          </div>
        </form>
      </Modal>
    </div>);
}
