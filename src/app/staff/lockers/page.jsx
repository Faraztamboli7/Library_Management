"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Lock, KeyRound, CheckCircle2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState, PillSelect, EmptyState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
export default function StaffLockersPage() {
    const { branchId, ctx } = useStaffContext();
    const [lockers, setLockers] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAlloc, setShowAlloc] = useState(false);
    const [form, setForm] = useState({ locker_id: "", student_id: "", start_date: new Date().toISOString().slice(0, 10), end_date: "" });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [lk, al, st] = await Promise.all([
            supabase.from("lockers").select("*").eq("branch_id", branchId).is("deleted_at", null).order("locker_number"),
            supabase.from("locker_allocations").select("*, lockers(locker_number, monthly_fee), students(enrollment_no, users(full_name))").eq("branch_id", branchId).order("created_at", { ascending: false }),
            supabase.from("students").select("id, enrollment_no, users(full_name)").eq("branch_id", branchId).eq("status", "approved").is("deleted_at", null),
        ]);
        setLockers(lk.data ?? []);
        setAllocations(al.data ?? []);
        setStudents(st.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const allocate = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        await supabase.from("locker_allocations").insert({ ...form, branch_id: branchId, status: "active" });
        await supabase.from("lockers").update({ status: "occupied" }).eq("id", form.locker_id);
        await triggerNotificationEvent({
            eventType: "locker_allocated",
            title: "Locker allocated to your account",
            message: `Your locker is active from ${form.start_date} to ${form.end_date}.`,
            branchId,
            studentId: form.student_id,
            targetRoleCode: "student",
        });
        setShowAlloc(false);
        loadData();
    };
    const vacate = async (a) => {
        const supabase = createClient();
        await supabase.from("locker_allocations").update({ status: "vacated" }).eq("id", a.id);
        await supabase.from("lockers").update({ status: "available" }).eq("id", a.locker_id);
        await triggerNotificationEvent({
            eventType: "locker_vacated",
            title: "Locker vacated",
            message: `Your locker (${a.lockers?.locker_number ?? ""}) has been marked vacated.`,
            branchId,
            studentId: a.student_id,
            targetRoleCode: "student",
        });
        loadData();
    };
    const activeBranchName = ctx?.branches?.find((b) => b.id === branchId)?.name ?? "Assigned Branch";
    const totalLockers = lockers.length;
    const occupiedLockers = lockers.filter((l) => l.status === "occupied").length;
    const availableLockers = lockers.filter((l) => l.status === "available").length;

    return (<div className="space-y-6">
      <PageHeader title="Branch Locker Management" description="Allocate lockers and record returns (pricing controlled by Owner/Admin)" actions={<button onClick={() => setShowAlloc(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
            <KeyRound className="h-4 w-4"/> Allocate Locker
          </button>}/>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <DashboardKpiCard title="Total Lockers" value={loading ? "—" : totalLockers} subtitle={activeBranchName} icon={Lock} tone="blue" />
        <DashboardKpiCard title="Available Lockers" value={loading ? "—" : availableLockers} subtitle="Ready to allocate" icon={CheckCircle2} tone="teal" />
        <DashboardKpiCard title="Occupied Lockers" value={loading ? "—" : occupiedLockers} subtitle="Currently assigned" icon={Users} tone="amber" />
      </div>

      {loading ? <LoadingState /> : (<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Branch Lockers ({totalLockers})</h3>
              <span className="text-xs text-slate-500">{occupiedLockers} occupied · {availableLockers} available</span>
            </div>
            {lockers.length === 0 ? <EmptyState title="No lockers configured for this branch" /> : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {lockers.map((l) => (<div key={l.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sm flex items-center gap-1"><Lock className="h-3.5 w-3.5"/> {l.locker_number}</span>
                      <StatusBadge status={l.status}/>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">₹{l.monthly_fee}/mo · {l.size}</p>
                  </div>))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h3 className="font-bold text-sm text-slate-900 mb-2">Locker Allocations</h3>
            {allocations.map((a) => (<div key={a.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                <div>
                  <p className="font-semibold">Locker {a.lockers?.locker_number} — {a.students?.users?.full_name}</p>
                  <p className="text-slate-500">{a.start_date} → {a.end_date}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status}/>
                  {a.status === "active" && <button onClick={() => vacate(a)} className="rounded border px-2 py-1">Return</button>}
                </div>
              </div>))}
          </div>
        </div>)}

      <Modal open={showAlloc} onClose={() => setShowAlloc(false)} title="Allocate Locker" maxWidth="max-w-sm">
        <form onSubmit={allocate} className="space-y-3 text-sm">
          <PillSelect required value={form.locker_id} onChange={(e) => setForm({ ...form, locker_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Available Locker...</option>
            {lockers.filter((l) => l.status === "available").map((l) => <option key={l.id} value={l.id}>{l.locker_number} (₹{l.monthly_fee})</option>)}
          </PillSelect>
          <PillSelect required value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Student...</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
          </PillSelect>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input type="date" required value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white">Confirm</button>
        </form>
      </Modal>
    </div>);
}
