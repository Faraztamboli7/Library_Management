"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Edit2, Eye, Power, Building2, IndianRupee } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";

const DESIGNATIONS = [
  { value: "Librarian", label: "Librarian" },
  { value: "Assistant Librarian", label: "Assistant Librarian" },
  { value: "Accounts Staff", label: "Accountant / Accounts Staff" },
  { value: "Study Hall Supervisor", label: "Receptionist / Study Hall Supervisor" },
];

export default function StaffPage() {
  const [staffList, setStaffList] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<any | null>(null);
  const [staffDetails, setStaffDetails] = useState<{ attendance: any[]; salaries: any[]; assignments: any[] } | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    employee_code: "",
    designation: "Librarian",
    primary_branch_id: "",
    joining_date: new Date().toISOString().slice(0, 10),
    base_salary: "25000",
    assigned_branch_ids: [] as string[],
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [stRes, brRes] = await Promise.all([
      supabase
        .from("staff")
        .select(
          "*, users(id, full_name, email, phone, is_active), branches!staff_primary_branch_id_fkey(id, code, name), staff_branch_assignments(id, branch_id, is_active, branches(code, name))"
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      supabase.from("branches").select("id, code, name").is("deleted_at", null).eq("is_active", true),
    ]);
    setStaffList(stRes.data ?? []);
    setBranches(brRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    const defaultBranch = branches[0]?.id ?? "";
    setForm({
      full_name: "",
      email: "",
      phone: "",
      employee_code: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      designation: "Librarian",
      primary_branch_id: defaultBranch,
      joining_date: new Date().toISOString().slice(0, 10),
      base_salary: "25000",
      assigned_branch_ids: defaultBranch ? [defaultBranch] : [],
    });
    setShowForm(true);
  };

  const openEdit = (s: any) => {
    setEditing(s);
    const activeAssigns = (s.staff_branch_assignments ?? [])
      .filter((a: any) => a.is_active)
      .map((a: any) => a.branch_id);
    setForm({
      full_name: s.users?.full_name ?? "",
      email: s.users?.email ?? "",
      phone: s.users?.phone ?? "",
      employee_code: s.employee_code,
      designation: s.designation,
      primary_branch_id: s.primary_branch_id,
      joining_date: s.joining_date,
      base_salary: String(s.base_salary),
      assigned_branch_ids: activeAssigns,
    });
    setShowForm(true);
  };

  const toggleBranchSelection = (bid: string) => {
    setForm((prev) => ({
      ...prev,
      assigned_branch_ids: prev.assigned_branch_ids.includes(bid)
        ? prev.assigned_branch_ids.filter((id) => id !== bid)
        : [...prev.assigned_branch_ids, bid],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();
    const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();

    if (editing) {
      await supabase
        .from("users")
        .update({ full_name: form.full_name, phone: form.phone })
        .eq("id", editing.user_id);

      await supabase
        .from("staff")
        .update({
          primary_branch_id: form.primary_branch_id,
          designation: form.designation,
          joining_date: form.joining_date,
          base_salary: Number(form.base_salary),
        })
        .eq("id", editing.id);

      // Sync branch assignments
      await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("staff_id", editing.id);
      const uniqueBranches = Array.from(new Set([form.primary_branch_id, ...form.assigned_branch_ids]));
      for (const bid of uniqueBranches) {
        await supabase.from("staff_branch_assignments").upsert(
          {
            staff_id: editing.id,
            branch_id: bid,
            assigned_by: ownerRow?.id,
            is_primary: bid === form.primary_branch_id,
            assigned_from: new Date().toISOString().slice(0, 10),
            is_active: true,
          },
          { onConflict: "staff_id,branch_id,assigned_from" }
        );
      }

      await logAudit({ branchId: form.primary_branch_id, action: "UPDATE", tableName: "staff", recordId: editing.id });
    } else {
      const { data: newUser } = await supabase
        .from("users")
        .insert({ full_name: form.full_name, email: form.email, phone: form.phone })
        .select()
        .single();

      if (newUser) {
        const { data: staffRole } = await supabase.from("roles").select("id").eq("code", "staff").single();
        if (staffRole) {
          await supabase.from("user_roles").insert({
            user_id: newUser.id,
            role_id: staffRole.id,
            assigned_by: ownerRow?.id,
          });
        }
        const { data: createdStaff } = await supabase
          .from("staff")
          .insert({
            user_id: newUser.id,
            primary_branch_id: form.primary_branch_id,
            employee_code: form.employee_code,
            designation: form.designation,
            joining_date: form.joining_date,
            base_salary: Number(form.base_salary),
          })
          .select()
          .single();

        if (createdStaff) {
          const uniqueBranches = Array.from(new Set([form.primary_branch_id, ...form.assigned_branch_ids]));
          for (const bid of uniqueBranches) {
            await supabase.from("staff_branch_assignments").insert({
              staff_id: createdStaff.id,
              branch_id: bid,
              assigned_by: ownerRow?.id,
              is_primary: bid === form.primary_branch_id,
              is_active: true,
            });
          }
          await logAudit({ branchId: form.primary_branch_id, action: "INSERT", tableName: "staff", recordId: createdStaff.id });
        }
      }
    }
    setSaving(false);
    setShowForm(false);
    loadData();
  };

  const toggleStatus = async (s: any) => {
    const supabase = createClient();
    const nextActive = !s.users?.is_active;
    await supabase.from("users").update({ is_active: nextActive }).eq("id", s.user_id);
    await supabase
      .from("staff")
      .update({ employment_status: nextActive ? "active" : "terminated" })
      .eq("id", s.id);
    await logAudit({ branchId: s.primary_branch_id, action: "UPDATE", tableName: "staff", recordId: s.id, newValues: { is_active: nextActive } });
    loadData();
  };

  const openProfile = async (s: any) => {
    setSelectedStaff(s);
    setStaffDetails(null);
    const supabase = createClient();
    const [attRes, salRes] = await Promise.all([
      supabase.from("staff_attendance").select("*, branches(code)").eq("staff_id", s.id).order("attendance_date", { ascending: false }).limit(10),
      supabase.from("salaries").select("*").eq("staff_id", s.id).order("salary_month", { ascending: false }).limit(6),
    ]);
    setStaffDetails({
      attendance: attRes.data ?? [],
      salaries: salRes.data ?? [],
      assignments: s.staff_branch_assignments ?? [],
    });
  };

  const filtered = staffList.filter((s) => {
    const q = search.toLowerCase();
    const matchesQuery =
      (s.users?.full_name ?? "").toLowerCase().includes(q) ||
      (s.employee_code ?? "").toLowerCase().includes(q) ||
      (s.users?.phone ?? "").toLowerCase().includes(q);
    const matchesBranch = branchFilter === "all" || s.primary_branch_id === branchFilter;
    return matchesQuery && matchesBranch;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Management"
        description="Manage Librarians, Assistant Librarians, Accountants & Receptionists (No Branch Manager role)"
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Staff
          </button>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row">
        <div className="flex flex-1 items-center gap-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by staff name, employee code, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-sm focus:outline-none"
          />
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="all">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} — {b.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState title="No staff found" description="Add staff members and assign them to branches." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Role / Designation</th>
                <th className="px-4 py-3">Assigned Branches</th>
                <th className="px-4 py-3">Base Salary</th>
                <th className="px-4 py-3">Joining Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{s.users?.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {s.employee_code} · {s.users?.phone}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">{s.designation}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {(s.staff_branch_assignments ?? [])
                        .filter((a: any) => a.is_active)
                        .map((a: any) => (
                          <span key={a.id} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            <Building2 className="h-3 w-3" /> {a.branches?.code}
                          </span>
                        ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">₹{Number(s.base_salary).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.joining_date}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.users?.is_active ? s.employment_status : "inactive"} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button onClick={() => openProfile(s)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="View Profile">
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => openEdit(s)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Edit">
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => toggleStatus(s)}
                        className={`rounded-lg border p-1.5 ${
                          s.users?.is_active ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                        }`}
                        title={s.users?.is_active ? "Deactivate" : "Activate"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Staff Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Staff Member" : "Add Staff Member"}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee Code *</label>
              <input required disabled={!!editing} value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email *</label>
              <input required type="email" disabled={!!editing} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role / Designation *</label>
              <select value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {DESIGNATIONS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Primary Branch *</label>
              <select required value={form.primary_branch_id} onChange={(e) => setForm({ ...form, primary_branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Joining Date *</label>
              <input type="date" required value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Base Salary (₹) *</label>
              <input type="number" required min="0" value={form.base_salary} onChange={(e) => setForm({ ...form, base_salary: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Authorized Branches</label>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <label key={b.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={form.assigned_branch_ids.includes(b.id) || form.primary_branch_id === b.id}
                    onChange={() => toggleBranchSelection(b.id)}
                  />
                  <span>{b.code}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {saving ? "Saving..." : editing ? "Update Staff" : "Create Staff"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Staff Profile Modal */}
      <Modal open={!!selectedStaff} onClose={() => setSelectedStaff(null)} title={selectedStaff?.users?.full_name ?? "Staff Profile"} maxWidth="max-w-2xl">
        {!staffDetails ? (
          <LoadingState />
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div><span className="text-slate-500">Employee Code:</span> <strong>{selectedStaff.employee_code}</strong></div>
              <div><span className="text-slate-500">Designation:</span> <strong>{selectedStaff.designation}</strong></div>
              <div><span className="text-slate-500">Email:</span> <strong>{selectedStaff.users?.email}</strong></div>
              <div><span className="text-slate-500">Base Salary:</span> <strong>₹{Number(selectedStaff.base_salary).toLocaleString("en-IN")}</strong></div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <IndianRupee className="h-3.5 w-3.5" /> Salary History
              </h4>
              {staffDetails.salaries.length === 0 ? (
                <p className="text-xs text-slate-400">No salary records generated yet.</p>
              ) : (
                <div className="space-y-1 text-xs">
                  {staffDetails.salaries.map((sal) => (
                    <div key={sal.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                      <span>{sal.salary_month}</span>
                      <span className="font-semibold">₹{Number(sal.net_amount).toLocaleString("en-IN")}</span>
                      <StatusBadge status={sal.payment_status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">Recent Attendance</h4>
              {staffDetails.attendance.length === 0 ? (
                <p className="text-xs text-slate-400">No attendance logs yet.</p>
              ) : (
                <div className="space-y-1 text-xs">
                  {staffDetails.attendance.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                      <span>{a.attendance_date} ({a.branches?.code})</span>
                      <StatusBadge status={a.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
