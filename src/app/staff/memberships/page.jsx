"use client";
import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, RefreshCw, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState, StyledDropdown } from "@/components/ui";
export default function StaffMembershipsPage() {
    const { branchId, ctx } = useStaffContext();
    const [plans, setPlans] = useState([]);
    const [memberships, setMemberships] = useState([]);
    const [approvedStudents, setApprovedStudents] = useState([]);
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAssign, setShowAssign] = useState(false);
    const [formError, setFormError] = useState("");
    const [form, setForm] = useState({
        student_id: "",
        plan_id: "",
        payment_method_id: "",
        payment_mode: "offline",
        start_date: new Date().toISOString().slice(0, 10),
    });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [plRes, memRes, stuRes, pmRes] = await Promise.all([
            supabase.from("membership_plans").select("*").eq("is_active", true).is("deleted_at", null).or(`branch_id.is.null,branch_id.eq.${branchId}`),
            supabase.from("memberships").select("*, students(enrollment_no, users(full_name, phone)), membership_plans(name, duration_days, price)").eq("branch_id", branchId).order("end_date"),
            supabase.from("students").select("id, enrollment_no, users(full_name)").eq("branch_id", branchId).eq("status", "approved").is("deleted_at", null),
            supabase.from("payment_methods").select("*").eq("is_active", true),
        ]);
        setPlans(plRes.data ?? []);
        setMemberships(memRes.data ?? []);
        setApprovedStudents(stuRes.data ?? []);
        const pms = pmRes.data ?? [];
        setMethods(pms);
        if (pms.length > 0 && !form.payment_method_id) {
            setForm((f) => ({ ...f, payment_method_id: String(pms[0].id) }));
        }
        setLoading(false);
    }, [branchId, form.payment_method_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const assignAndActivate = async (e) => {
        e.preventDefault();
        setFormError("");
        const supabase = createClient();
        const plan = plans.find((p) => p.id === form.plan_id);
        if (!plan) {
            setFormError("Please select a membership plan.");
            return;
        }
        if (!form.student_id || !form.payment_method_id) {
            setFormError("Please select a student and payment method.");
            return;
        }
        const end = new Date(form.start_date);
        end.setDate(end.getDate() + Number(plan.duration_days));
        const endStr = end.toISOString().slice(0, 10);
        const { data: mem, error: memError } = await supabase
            .from("memberships")
            .insert({
            student_id: form.student_id,
            branch_id: branchId,
            plan_id: plan.id,
            start_date: form.start_date,
            end_date: endStr,
            status: "active",
            approved_by: ctx?.userId,
        })
            .select()
            .single();
        if (memError || !mem) {
            setFormError(memError?.message ?? "Could not activate membership.");
            return;
        }
        const [{ error: paymentError }, { error: historyError }] = await Promise.all([
            supabase.from("payments").insert({
                branch_id: branchId,
                student_id: form.student_id,
                payment_method_id: Number(form.payment_method_id),
                payment_for: "membership",
                reference_id: mem.id,
                amount: plan.price,
                payment_mode: form.payment_mode,
                status: "completed",
                collected_by: ctx?.userId,
            }),
            supabase.from("membership_history").insert({
                membership_id: mem.id,
                branch_id: branchId,
                action_type: "created",
                new_end_date: endStr,
                renewal_amount: plan.price,
                performed_by: ctx?.userId,
                notes: `Activated ${plan.name}`,
            }),
        ]);
        if (paymentError || historyError) {
            setFormError(paymentError?.message ?? historyError?.message);
            return;
        }
            await logAudit({ branchId, action: "INSERT", tableName: "memberships", recordId: mem.id });
        setShowAssign(false);
        loadData();
    };
    const renew = async (m) => {
        const supabase = createClient();
        const days = m.membership_plans?.duration_days ?? 30;
        const d = new Date(m.end_date) > new Date() ? new Date(m.end_date) : new Date();
        d.setDate(d.getDate() + days);
        const newEnd = d.toISOString().slice(0, 10);
        const { error: updateError } = await supabase.from("memberships").update({ end_date: newEnd, status: "active" }).eq("id", m.id);
        if (updateError) return;
        const { error: historyError } = await supabase.from("membership_history").insert({
            membership_id: m.id,
            branch_id: branchId,
            action_type: "renewed",
            previous_end_date: m.end_date,
            new_end_date: newEnd,
            renewal_amount: m.membership_plans?.price ?? 0,
            performed_by: ctx?.userId,
            notes: "Renewed by Librarian",
        });
        if (historyError) return;
        await Promise.allSettled([
            triggerNotificationEvent({
                eventType: "membership_renewed",
                title: "Membership renewed",
                message: `Your ${m.membership_plans?.name ?? "library"} membership has been extended until ${newEnd}.`,
                branchId,
                studentId: m.student_id,
                targetRoleCode: "student",
            }),
            triggerNotificationEvent({
                eventType: "membership_renewed",
                title: `Membership renewed – ${m.students?.users?.full_name ?? "Student"}`,
                message: `Extended ${m.membership_plans?.name ?? "plan"} until ${newEnd}.`,
                branchId,
                targetRoleCode: "owner",
            }),
        ]);
        loadData();
    };
    return (<div className="space-y-6">
      <PageHeader title="Branch Membership Operations" description="Assign and renew Admin-configured membership plans for approved students" actions={<button onClick={() => setShowAssign(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
            <Plus className="h-4 w-4"/> Activate Membership
          </button>}/>

      {/* Read-Only Admin Plans */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {plans.map((p) => (<div key={p.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-emerald-700">{p.plan_type.replace(/_/g, " ")}</p>
            <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
            <p className="mt-1 text-lg font-bold">₹{p.price} <span className="text-xs font-normal text-slate-500">/ {p.duration_days}d</span></p>
          </div>))}
      </div>

      {loading ? <LoadingState /> : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {memberships.map((m) => (<tr key={m.id}>
                  <td className="px-4 py-3 font-semibold">{m.students?.users?.full_name} ({m.students?.enrollment_no})</td>
                  <td className="px-4 py-3">{m.membership_plans?.name}</td>
                  <td className="px-4 py-3">{m.start_date} → <strong>{m.end_date}</strong></td>
                  <td className="px-4 py-3"><StatusBadge status={m.status}/></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => renew(m)} className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100">
                      <RefreshCw className="h-3 w-3"/> Renew
                    </button>
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      <Modal open={showAssign} onClose={() => setShowAssign(false)} title="Activate Membership (Approved Students Only)" maxWidth="max-w-md">
        <form onSubmit={assignAndActivate} className="space-y-4 text-sm">
          {formError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{formError}</div>}
          <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
            Approved student
            <StyledDropdown
              required
              label="Approved student"
              value={form.student_id}
              onChange={(value) => setForm({ ...form, student_id: value })}
              className="w-full"
              options={[
                { value: "", label: "Select approved student..." },
                ...approvedStudents.map((student) => ({
                  value: student.id,
                  label: `${student.users?.full_name ?? "Student"} — ${student.enrollment_no}`,
                })),
              ]}
            />
          </label>
          <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
            Membership plan
            <StyledDropdown
              required
              label="Membership plan"
              value={form.plan_id}
              onChange={(value) => setForm({ ...form, plan_id: value })}
              className="w-full"
              options={[
                { value: "", label: "Select plan..." },
                ...plans.map((plan) => ({
                  value: plan.id,
                  label: `${plan.name} — ₹${plan.price}`,
                })),
              ]}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
              Payment method
              <StyledDropdown
                required
                label="Payment method"
                value={form.payment_method_id}
                onChange={(value) => setForm({ ...form, payment_method_id: value })}
                className="w-full"
                options={methods.map((method) => ({
                  value: String(method.id),
                  label: method.name,
                }))}
              />
            </label>
            <label className="block min-w-0 space-y-1.5 text-xs font-medium text-slate-600">
              Start date
              <input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="min-h-11 w-full rounded-xl border border-[#d5e2dd] bg-white px-3 py-2 text-sm text-[#0B3D33]"/>
            </label>
          </div>
          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#005F5B] py-3 text-sm font-semibold text-white transition hover:bg-[#004A47]">
            <CreditCard className="h-4 w-4"/> Collect & Activate
          </button>
        </form>
      </Modal>
    </div>);
}
