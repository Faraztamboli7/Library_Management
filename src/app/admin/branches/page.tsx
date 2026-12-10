"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Plus,
  Search,
  Edit2,
  Eye,
  Power,
  Clock,
  Calendar,
  MapPin,
  Phone,
  Users,
  BookOpen,
  Armchair,
  IndianRupee,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function BranchesPage() {
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<any | null>(null);
  const [branchDetails, setBranchDetails] = useState<{
    staff: any[];
    students: any[];
    booksCount: number;
    seatsCount: number;
    income: number;
    expenses: number;
    timings: any[];
    holidays: any[];
  } | null>(null);

  const [form, setForm] = useState({
    code: "",
    name: "",
    address: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
    phone: "",
    email: "",
  });

  const [holidayForm, setHolidayForm] = useState({ holiday_date: "", name: "" });
  const [saving, setSaving] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("branches")
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: true });
    setBranches(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: "", name: "", address: "", city: "", state: "Maharashtra", pincode: "", phone: "", email: "" });
    setShowForm(true);
  };

  const openEdit = (b: any) => {
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      address: b.address,
      city: b.city,
      state: b.state,
      pincode: b.pincode ?? "",
      phone: b.phone ?? "",
      email: b.email ?? "",
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();

    if (editing) {
      const { error } = await supabase.from("branches").update(form).eq("id", editing.id);
      if (!error) {
        await logAudit({ branchId: editing.id, action: "UPDATE", tableName: "branches", recordId: editing.id, newValues: form });
      }
    } else {
      const { data: ownerUser } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
      const { data: created, error } = await supabase
        .from("branches")
        .insert({ ...form, owner_id: ownerUser?.id })
        .select()
        .single();
      if (!error && created) {
        await supabase.from("branch_settings").insert({ branch_id: created.id });
        const timings = DAYS.map((_, idx) => ({
          branch_id: created.id,
          day_of_week: idx,
          open_time: "06:00",
          close_time: "23:00",
          is_closed: false,
        }));
        await supabase.from("branch_timings").insert(timings);
        await logAudit({ branchId: created.id, action: "INSERT", tableName: "branches", recordId: created.id, newValues: form });
      }
    }
    setSaving(false);
    setShowForm(false);
    loadBranches();
  };

  const toggleActive = async (b: any) => {
    const supabase = createClient();
    await supabase.from("branches").update({ is_active: !b.is_active }).eq("id", b.id);
    await logAudit({
      branchId: b.id,
      action: "UPDATE",
      tableName: "branches",
      recordId: b.id,
      newValues: { is_active: !b.is_active },
    });
    loadBranches();
  };

  const openDetails = async (b: any) => {
    setSelectedBranch(b);
    setBranchDetails(null);
    const supabase = createClient();
    const [staffRes, stuRes, copiesRes, seatsRes, payRes, expRes, timRes, holRes] = await Promise.all([
      supabase.from("staff_branch_assignments").select("id, is_primary, staff(employee_code, designation, users(full_name))").eq("branch_id", b.id).eq("is_active", true),
      supabase.from("students").select("id, enrollment_no, status, users(full_name, phone)").eq("branch_id", b.id).is("deleted_at", null),
      supabase.from("book_copies").select("id", { count: "exact", head: true }).eq("branch_id", b.id).is("deleted_at", null),
      supabase.from("seats").select("id", { count: "exact", head: true }).eq("branch_id", b.id).is("deleted_at", null),
      supabase.from("payments").select("amount").eq("branch_id", b.id).eq("status", "completed"),
      supabase.from("expenses").select("amount").eq("branch_id", b.id),
      supabase.from("branch_timings").select("*").eq("branch_id", b.id).order("day_of_week"),
      supabase.from("holidays").select("*").eq("branch_id", b.id).order("holiday_date"),
    ]);

    setBranchDetails({
      staff: staffRes.data ?? [],
      students: stuRes.data ?? [],
      booksCount: copiesRes.count ?? 0,
      seatsCount: seatsRes.count ?? 0,
      income: (payRes.data ?? []).reduce((s, p) => s + Number(p.amount), 0),
      expenses: (expRes.data ?? []).reduce((s, e) => s + Number(e.amount), 0),
      timings: timRes.data ?? [],
      holidays: holRes.data ?? [],
    });
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranch || !holidayForm.holiday_date || !holidayForm.name) return;
    const supabase = createClient();
    await supabase.from("holidays").insert({
      branch_id: selectedBranch.id,
      holiday_date: holidayForm.holiday_date,
      name: holidayForm.name,
    });
    setHolidayForm({ holiday_date: "", name: "" });
    openDetails(selectedBranch);
  };

  const filtered = branches.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.code.toLowerCase().includes(search.toLowerCase()) ||
      b.city.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Management"
        description="Add, configure, and monitor all library and study hall branches centrally"
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Branch
          </button>
        }
      />

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by branch name, code, or city..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full text-sm focus:outline-none"
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState title="No branches found" description="Create your first library branch to get started." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => (
            <div key={b.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">{b.code}</span>
                      <h3 className="text-sm font-bold text-slate-900">{b.name}</h3>
                    </div>
                  </div>
                  <StatusBadge status={b.is_active ? "active" : "inactive"} />
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{b.address}, {b.city}, {b.state} {b.pincode}</span>
                  </p>
                  {b.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>{b.phone}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  onClick={() => openDetails(b)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEdit(b)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    title="Edit Branch"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => toggleActive(b)}
                    className={`rounded-lg border p-1.5 ${
                      b.is_active
                        ? "border-rose-200 text-rose-600 hover:bg-rose-50"
                        : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                    }`}
                    title={b.is_active ? "Deactivate Branch" : "Activate Branch"}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Branch Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Branch" : "Add New Branch"}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Code *</label>
              <input
                required
                placeholder="e.g. PUN-KP"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">City *</label>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Branch Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Address *</label>
            <textarea
              required
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
              <input
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pincode</label>
              <input
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {saving ? "Saving..." : editing ? "Update Branch" : "Create Branch"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Branch Details Modal */}
      <Modal
        open={!!selectedBranch}
        onClose={() => setSelectedBranch(null)}
        title={selectedBranch ? `${selectedBranch.name} (${selectedBranch.code})` : "Branch Details"}
        maxWidth="max-w-3xl"
      >
        {!branchDetails ? (
          <LoadingState label="Loading branch analytics..." />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Users className="h-3.5 w-3.5" /> Students</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.students.length}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><BookOpen className="h-3.5 w-3.5" /> Book Copies</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.booksCount}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Armchair className="h-3.5 w-3.5" /> Seats</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.seatsCount}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><IndianRupee className="h-3.5 w-3.5" /> Net</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  ₹{(branchDetails.income - branchDetails.expenses).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Users className="h-3.5 w-3.5" /> Assigned Staff
                </h4>
                <div className="space-y-1.5 rounded-lg border border-slate-200 p-3 text-xs">
                  {branchDetails.staff.length === 0 ? (
                    <p className="text-slate-400">No staff assigned.</p>
                  ) : (
                    branchDetails.staff.map((s) => (
                      <div key={s.id} className="flex justify-between">
                        <span className="font-medium text-slate-800">{s.staff?.users?.full_name}</span>
                        <span className="text-slate-500">{s.staff?.designation}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> Working Timings
                </h4>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3 text-xs">
                  {branchDetails.timings.map((t) => (
                    <div key={t.id} className="flex justify-between">
                      <span className="font-medium text-slate-700">{DAYS[t.day_of_week]}</span>
                      <span className="text-slate-500">
                        {t.is_closed ? "Closed" : `${t.open_time.slice(0, 5)} – ${t.close_time.slice(0, 5)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Branch Holidays
              </h4>
              <form onSubmit={addHoliday} className="mb-2 flex gap-2">
                <input
                  type="date"
                  required
                  value={holidayForm.holiday_date}
                  onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Holiday name (e.g. Gudi Padwa)"
                  value={holidayForm.name}
                  onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
                  Add
                </button>
              </form>
              <div className="space-y-1 text-xs text-slate-600">
                {branchDetails.holidays.map((h) => (
                  <div key={h.id} className="flex justify-between rounded border border-slate-100 px-2.5 py-1.5">
                    <span className="font-medium">{h.name}</span>
                    <span>{h.holiday_date}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
