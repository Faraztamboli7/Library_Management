"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Lock, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, StyledDropdown } from "@/components/ui";
export default function LockersPage() {
    const [lockers, setLockers] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [branches, setBranches] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showAllocModal, setShowAllocModal] = useState(false);
    const [lockerForm, setLockerForm] = useState({ branch_id: "", locker_number: "", size: "medium", monthly_fee: "300" });
    const [allocForm, setAllocForm] = useState({ locker_id: "", student_id: "", start_date: new Date().toISOString().slice(0, 10), end_date: "" });
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [lkRes, alRes, brRes, stRes] = await Promise.all([
            supabase.from("lockers").select("*, branches(code, name)").is("deleted_at", null).order("locker_number"),
            supabase.from("locker_allocations").select("*, lockers(locker_number, monthly_fee), branches(code), students(enrollment_no, users(full_name))").order("created_at", { ascending: false }),
            supabase.from("branches").select("id, code, name").is("deleted_at", null),
            supabase.from("students").select("id, enrollment_no, branch_id, users(full_name)").is("deleted_at", null).eq("status", "approved"),
        ]);
        setLockers(lkRes.data ?? []);
        setAllocations(alRes.data ?? []);
        const brs = brRes.data ?? [];
        setBranches(brs);
        setStudents(stRes.data ?? []);
        if (brs.length > 0 && !lockerForm.branch_id) {
            setLockerForm((f) => ({ ...f, branch_id: brs[0].id }));
        }
        setLoading(false);
    }, [lockerForm.branch_id]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const addLocker = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const { data } = await supabase
            .from("lockers")
            .insert({
            branch_id: lockerForm.branch_id,
            locker_number: lockerForm.locker_number,
            size: lockerForm.size,
            monthly_fee: Number(lockerForm.monthly_fee),
        })
            .select()
            .single();
        if (data) {
            await logAudit({ branchId: lockerForm.branch_id, action: "INSERT", tableName: "lockers", recordId: data.id });
        }
        setShowAddModal(false);
        loadData();
    };
    const allocateLocker = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const lk = lockers.find((l) => l.id === allocForm.locker_id);
        if (!lk)
            return;
        await supabase.from("locker_allocations").insert({
            branch_id: lk.branch_id,
            locker_id: lk.id,
            student_id: allocForm.student_id,
            start_date: allocForm.start_date,
            end_date: allocForm.end_date,
            status: "active",
        });
        await supabase.from("lockers").update({ status: "occupied" }).eq("id", lk.id);
        setShowAllocModal(false);
        loadData();
    };
    const vacateLocker = async (alloc) => {
        const supabase = createClient();
        await supabase.from("locker_allocations").update({ status: "vacated" }).eq("id", alloc.id);
        await supabase.from("lockers").update({ status: "available" }).eq("id", alloc.locker_id);
        loadData();
    };
    return (<div className="locker-management-page space-y-5">
      <PageHeader title="Locker Management" dashboardStyle actions={<div className="flex flex-wrap gap-2">
            <button onClick={() => setShowAllocModal(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <KeyRound className="h-4 w-4"/> Allocate Locker
            </button>
            <button onClick={() => setShowAddModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b3d33] px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <Plus className="h-4 w-4"/> Add Locker
            </button>
          </div>}/>

      {loading ? (<LoadingState />) : (<div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="locker-panel rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
            <h2 className="mb-4 text-sm font-semibold text-[#0b3d33]">All Lockers ({lockers.length})</h2>
            {lockers.length === 0 ? (<EmptyState title="No lockers configured"/>) : (<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {lockers.map((l) => (<div key={l.id} className="locker-item-card rounded-xl border border-[#e1ebe7] bg-[#fbfdfc] p-3 transition hover:border-[#b7cec4] hover:bg-white hover:shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-[#183f36]">
                        <Lock className="h-3.5 w-3.5 text-[#0b6b57]"/> {l.locker_number}
                      </span>
                      <StatusBadge status={l.status}/>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{l.branches?.code} · {l.size}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-700">₹{l.monthly_fee}/mo</p>
                  </div>))}
              </div>)}
          </div>

          <div className="locker-panel rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
            <h2 className="mb-4 text-sm font-semibold text-[#0b3d33]">Allocation & Return History</h2>
            {allocations.length === 0 ? (<EmptyState title="No locker allocations yet"/>) : (<div className="space-y-2 text-xs">
                {allocations.map((a) => (<div key={a.id} className="locker-allocation-row flex items-center justify-between rounded-xl border border-[#e1ebe7] bg-[#fbfdfc] p-3 transition hover:bg-white">
                    <div>
                      <p className="font-semibold text-[#183f36]">
                        Locker {a.lockers?.locker_number} ({a.branches?.code}) — {a.students?.users?.full_name}
                      </p>
                      <p className="text-slate-500">{a.start_date} → {a.end_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status}/>
                      {a.status === "active" && (<button onClick={() => vacateLocker(a)} className="rounded-lg border border-[#d5e2dd] px-2.5 py-1.5 text-[11px] font-semibold text-[#0b3d33] transition hover:bg-[#f3f8f6]">
                          Vacate
                        </button>)}
                    </div>
                  </div>))}
              </div>)}
          </div>
        </div>)}

      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Locker" maxWidth="max-w-sm" className="locker-modal">
        <form onSubmit={addLocker} className="locker-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <StyledDropdown
              label="Branch"
              required
              value={lockerForm.branch_id}
              onChange={(value) => setLockerForm({ ...lockerForm, branch_id: value })}
              className="w-full"
              options={branches.map((branch) => ({ value: branch.id, label: branch.code }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Locker # *</label>
              <input required placeholder="e.g. L-102" value={lockerForm.locker_number} onChange={(e) => setLockerForm({ ...lockerForm, locker_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Monthly Fee (₹)</label>
              <input type="number" required value={lockerForm.monthly_fee} onChange={(e) => setLockerForm({ ...lockerForm, monthly_fee: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Size</label>
            <StyledDropdown
              label="Size"
              value={lockerForm.size}
              onChange={(value) => setLockerForm({ ...lockerForm, size: value })}
              className="w-full"
              options={[
                { value: "small", label: "Small" },
                { value: "medium", label: "Medium" },
                { value: "large", label: "Large" },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Save Locker</button>
          </div>
        </form>
      </Modal>

      <Modal open={showAllocModal} onClose={() => setShowAllocModal(false)} title="Allocate Locker" maxWidth="max-w-sm" className="locker-modal">
        <form onSubmit={allocateLocker} className="locker-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Available Locker *</label>
            <StyledDropdown
              label="Available Locker"
              required
              value={allocForm.locker_id}
              onChange={(value) => setAllocForm({ ...allocForm, locker_id: value })}
              className="w-full"
              options={[
                { value: "", label: "Select Locker..." },
                ...lockers.filter((locker) => locker.status === "available").map((locker) => ({
                  value: locker.id,
                  label: `${locker.branches?.code} — ${locker.locker_number} (₹${locker.monthly_fee})`,
                })),
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Student *</label>
            <StyledDropdown
              label="Student"
              required
              value={allocForm.student_id}
              onChange={(value) => setAllocForm({ ...allocForm, student_id: value })}
              className="w-full"
              options={[
                { value: "", label: "Select Student..." },
                ...students.map((student) => ({
                  value: student.id,
                  label: `${student.users?.full_name} (${student.enrollment_no})`,
                })),
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Start Date *</label>
              <input type="date" required value={allocForm.start_date} onChange={(e) => setAllocForm({ ...allocForm, start_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">End Date *</label>
              <input type="date" required value={allocForm.end_date} onChange={(e) => setAllocForm({ ...allocForm, end_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAllocModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Allocate</button>
          </div>
        </form>
      </Modal>
    </div>);
}
