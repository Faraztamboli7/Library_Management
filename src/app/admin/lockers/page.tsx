"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Lock, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";

export default function LockersPage() {
  const [lockers, setLockers] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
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

  const addLocker = async (e: React.FormEvent) => {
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

  const allocateLocker = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const lk = lockers.find((l) => l.id === allocForm.locker_id);
    if (!lk) return;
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

  const vacateLocker = async (alloc: any) => {
    const supabase = createClient();
    await supabase.from("locker_allocations").update({ status: "vacated" }).eq("id", alloc.id);
    await supabase.from("lockers").update({ status: "available" }).eq("id", alloc.locker_id);
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Locker Management"
        description="Configure branch lockers, monthly fees, student allocations, and expiry tracking"
        actions={
          <div className="flex gap-2">
            <button onClick={() => setShowAllocModal(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <KeyRound className="h-4 w-4" /> Allocate Locker
            </button>
            <button onClick={() => setShowAddModal(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-4 w-4" /> Add Locker
            </button>
          </div>
        }
      />

      {loading ? (
        <LoadingState />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">All Lockers ({lockers.length})</h2>
            {lockers.length === 0 ? (
              <EmptyState title="No lockers configured" />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {lockers.map((l) => (
                  <div key={l.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                        <Lock className="h-3.5 w-3.5 text-slate-500" /> {l.locker_number}
                      </span>
                      <StatusBadge status={l.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{l.branches?.code} · {l.size}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-700">₹{l.monthly_fee}/mo</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Allocation & Return History</h2>
            {allocations.length === 0 ? (
              <EmptyState title="No locker allocations yet" />
            ) : (
              <div className="space-y-2 text-xs">
                {allocations.map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        Locker {a.lockers?.locker_number} ({a.branches?.code}) — {a.students?.users?.full_name}
                      </p>
                      <p className="text-slate-500">{a.start_date} → {a.end_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status} />
                      {a.status === "active" && (
                        <button onClick={() => vacateLocker(a)} className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50">
                          Vacate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Locker" maxWidth="max-w-sm">
        <form onSubmit={addLocker} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <select required value={lockerForm.branch_id} onChange={(e) => setLockerForm({ ...lockerForm, branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Locker # *</label>
              <input required placeholder="e.g. L-102" value={lockerForm.locker_number} onChange={(e) => setLockerForm({ ...lockerForm, locker_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Monthly Fee (₹)</label>
              <input type="number" required value={lockerForm.monthly_fee} onChange={(e) => setLockerForm({ ...lockerForm, monthly_fee: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Size</label>
            <select value={lockerForm.size} onChange={(e) => setLockerForm({ ...lockerForm, size: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Save Locker</button>
          </div>
        </form>
      </Modal>

      <Modal open={showAllocModal} onClose={() => setShowAllocModal(false)} title="Allocate Locker" maxWidth="max-w-sm">
        <form onSubmit={allocateLocker} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Available Locker *</label>
            <select required value={allocForm.locker_id} onChange={(e) => setAllocForm({ ...allocForm, locker_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Locker...</option>
              {lockers.filter((l) => l.status === "available").map((l) => (
                <option key={l.id} value={l.id}>{l.branches?.code} — {l.locker_number} (₹{l.monthly_fee})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Student *</label>
            <select required value={allocForm.student_id} onChange={(e) => setAllocForm({ ...allocForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Student...</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Start Date *</label>
              <input type="date" required value={allocForm.start_date} onChange={(e) => setAllocForm({ ...allocForm, start_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">End Date *</label>
              <input type="date" required value={allocForm.end_date} onChange={(e) => setAllocForm({ ...allocForm, end_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAllocModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Allocate</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
