"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Search, Edit2, Eye, Power, Clock, Calendar, MapPin, Phone, Users, BookOpen, Armchair, IndianRupee, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, ConfirmDialog, PillSelect } from "@/components/ui";
import AdminStaffManagement from "@/components/AdminStaffManagement";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const createDraftKey = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const createHallDraft = () => ({
    key: createDraftKey(),
    name: "",
    seat_count: "40",
    prefix: "A-",
    start_num: "1",
    seat_type: "regular",
    has_ac: true,
    has_wifi: true,
});
const createFloorDraft = (floor_number) => ({
    key: createDraftKey(),
    floor_number: String(floor_number),
    name: "",
    halls: [],
});
const getSeatPreview = (hall) => {
    const count = Number(hall.seat_count);
    const start = Number(hall.start_num);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(start) || start < 1) return [];
    return Array.from({ length: Math.min(count, 12) }, (_, index) => `${hall.prefix.trim()}${start + index}`);
};
export default function BranchesPage() {
    const [branches, setBranches] = useState([]);
    const [branchStaff, setBranchStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [activeTab, setActiveTab] = useState("branches");
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [branchDetails, setBranchDetails] = useState(null);
    const [saveError, setSaveError] = useState("");
    const [facilityFloors, setFacilityFloors] = useState([]);
    const [confirmBranch, setConfirmBranch] = useState(null);
    const [form, setForm] = useState({
        code: "",
        name: "",
        address: "",
        city: "",
        state: "Maharashtra",
        pincode: "",
        phone: "",
        email: "",
        manager_staff_id: "",
        open_time: "06:00",
        close_time: "23:00",
        is_active: true,
    });
    const [holidayForm, setHolidayForm] = useState({ holiday_date: "", name: "" });
    const [saving, setSaving] = useState(false);
    const loadBranches = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [branchResult, staffResult] = await Promise.all([
            supabase.from("branches").select("*").is("deleted_at", null).order("created_at", { ascending: true }),
            supabase.from("staff").select("id, designation, employment_status, users(full_name, is_active)").is("deleted_at", null),
        ]);
        if (branchResult.error) {
            console.error("Unable to load branches:", branchResult.error.message);
            setSaveError(branchResult.error.message);
        } else if (staffResult.error) {
            console.error("Unable to load staff for branch management:", staffResult.error.message);
            setSaveError(staffResult.error.message);
        }
        setBranches(branchResult.data ?? []);
        setBranchStaff((staffResult.data ?? []).filter((staff) => staff.users?.is_active && staff.employment_status === "active"));
        setLoading(false);
    }, []);
    useEffect(() => {
        loadBranches();
    }, [loadBranches]);
    const openCreate = () => {
        setEditing(null);
        setSaveError("");
        setFacilityFloors([]);
        setForm({ code: "", name: "", address: "", city: "", state: "Maharashtra", pincode: "", phone: "", email: "", manager_staff_id: "", open_time: "06:00", close_time: "23:00", is_active: true });
        setShowForm(true);
    };
    const openEdit = async (b) => {
        setEditing(b);
        setSaveError("");
        setFacilityFloors([]);
        const { data: timings, error } = await createClient().from("branch_timings").select("*").eq("branch_id", b.id).order("day_of_week");
        if (error) console.error("Unable to load branch timings:", error.message);
        const typicalTiming = (timings ?? []).find((timing) => !timing.is_closed) ?? timings?.[0];
        setForm({
            code: b.code,
            name: b.name,
            address: b.address,
            city: b.city,
            state: b.state,
            pincode: b.pincode ?? "",
            phone: b.phone ?? "",
            email: b.email ?? "",
            manager_staff_id: b.manager_staff_id ?? "",
            open_time: typicalTiming?.open_time?.slice(0, 5) ?? "06:00",
            close_time: typicalTiming?.close_time?.slice(0, 5) ?? "23:00",
            is_active: b.is_active,
        });
        setShowForm(true);
    };
    const addFloorDraft = () => {
        setFacilityFloors((current) => {
            const nextNumber = Math.max(0, ...current.map((floor) => Number(floor.floor_number) || 0)) + 1;
            return [...current, createFloorDraft(nextNumber)];
        });
    };
    const updateFloorDraft = (floorKey, changes) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey ? { ...floor, ...changes } : floor));
    };
    const addHallDraft = (floorKey) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey
            ? { ...floor, halls: [...floor.halls, createHallDraft()] }
            : floor));
    };
    const updateHallDraft = (floorKey, hallKey, changes) => {
        setFacilityFloors((current) => current.map((floor) => floor.key === floorKey
            ? { ...floor, halls: floor.halls.map((hall) => hall.key === hallKey ? { ...hall, ...changes } : hall) }
            : floor));
    };
    const validateFacilityDraft = () => {
        const floorNumbers = new Set();
        const hallNames = new Set();
        for (const floor of facilityFloors) {
            const floorNumber = Number(floor.floor_number);
            if (!Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber > 32767) {
                return "Floor numbers must be whole numbers from 0 to 32767.";
            }
            if (floorNumbers.has(floorNumber)) return `Floor number ${floorNumber} is repeated.`;
            floorNumbers.add(floorNumber);
            if (!floor.name.trim()) return "Enter a name for every configured floor.";
            if (floor.halls.length === 0) return `Add at least one study hall to ${floor.name.trim()}.`;

            for (const hall of floor.halls) {
                const hallName = hall.name.trim();
                if (!hallName) return "Enter a name for every study hall.";
                const normalizedHallName = hallName.toLocaleLowerCase();
                if (hallNames.has(normalizedHallName)) return `Study hall name "${hallName}" is repeated.`;
                hallNames.add(normalizedHallName);

                const seatCount = Number(hall.seat_count);
                const startNumber = Number(hall.start_num);
                if (!Number.isSafeInteger(seatCount) || seatCount < 1 || seatCount > 10000) {
                    return `Enter a seat count from 1 to 10000 for ${hallName}.`;
                }
                if (!Number.isSafeInteger(startNumber) || startNumber < 1 || !Number.isSafeInteger(startNumber + seatCount - 1)) {
                    return `Enter a valid starting seat number for ${hallName}.`;
                }
                const lastSeatNumber = `${hall.prefix.trim()}${startNumber + seatCount - 1}`;
                if (lastSeatNumber.length > 30) return `Generated seat numbers for ${hallName} exceed the 30-character limit.`;
                if (!["regular", "power_outlet", "cabin"].includes(hall.seat_type)) {
                    return `Select a supported seat type for ${hallName}.`;
                }
            }
        }
        return "";
    };
    const handleSave = async (e) => {
        e.preventDefault();
        setSaveError("");
        if (!editing) {
            const facilityError = validateFacilityDraft();
            if (facilityError) {
                setSaveError(facilityError);
                return;
            }
        }
        setSaving(true);
        const supabase = createClient();
        const { open_time, close_time, ...branchForm } = form;
        const branchPayload = { ...branchForm, manager_staff_id: branchForm.manager_staff_id || null };
        let branchId = editing?.id;
        let saveFailed = false;
        if (editing?.is_active && !branchForm.is_active &&
            !window.confirm("Deactivate this branch? Its staff branch assignments will be disabled, but staff records will be kept.")) {
            setSaving(false);
            return;
        }
        if (editing) {
            const { error } = await supabase.from("branches").update(branchPayload).eq("id", editing.id);
            if (error) {
                setSaveError(error.message);
                saveFailed = true;
            } else {
                await logAudit({ branchId: editing.id, action: "UPDATE", tableName: "branches", recordId: editing.id, newValues: branchPayload });
                if (editing.is_active && !branchForm.is_active) {
                    const { error: assignmentError } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("branch_id", editing.id);
                    if (assignmentError) {
                        setSaveError(`Branch was deactivated, but staff assignments could not be updated: ${assignmentError.message}`);
                        saveFailed = true;
                    }
                }
            }
        }
        else {
            const { data: createdBranchId, error } = await supabase.rpc("create_branch_with_facilities", {
                p_branch_data: { ...branchPayload, open_time, close_time },
                p_floors: facilityFloors.map((floor) => ({
                    floor_number: Number(floor.floor_number),
                    name: floor.name.trim(),
                    halls: floor.halls.map((hall) => ({
                        name: hall.name.trim(),
                        seat_count: Number(hall.seat_count),
                        prefix: hall.prefix.trim(),
                        start_num: Number(hall.start_num),
                        seat_type: hall.seat_type,
                        has_ac: hall.has_ac,
                        has_wifi: hall.has_wifi,
                    })),
                })),
            });
            if (error || !createdBranchId) {
                setSaveError(error?.message ?? "Branch and facility setup could not be saved.");
                saveFailed = true;
            } else {
                branchId = createdBranchId;
                await logAudit({ branchId: createdBranchId, action: "INSERT", tableName: "branches", recordId: createdBranchId, newValues: form });
            }
        }
        if (editing && !saveFailed) {
            const { error: settingsError } = await supabase.from("branch_settings").upsert({ branch_id: editing.id }, { onConflict: "branch_id" });
            if (settingsError) {
                setSaveError(settingsError.message);
                saveFailed = true;
            }
        }
        if (!saveFailed && editing && branchId) {
            const { data: existingTimings, error: timingLoadError } = await supabase.from("branch_timings").select("id, day_of_week").eq("branch_id", branchId);
            if (timingLoadError) {
                setSaveError(timingLoadError.message);
                saveFailed = true;
            } else {
                for (const day of DAYS.keys()) {
                    const timingPayload = { branch_id: branchId, day_of_week: day, open_time, close_time, is_closed: false };
                    const current = existingTimings?.find((timing) => timing.day_of_week === day);
                    const { error } = current
                        ? await supabase.from("branch_timings").update({ open_time, close_time }).eq("id", current.id)
                        : await supabase.from("branch_timings").insert(timingPayload);
                    if (error) {
                        setSaveError(error.message);
                        saveFailed = true;
                        break;
                    }
                }
            }
        }
        setSaving(false);
        if (!saveFailed) {
            setShowForm(false);
            await loadBranches();
        }
    };
    const toggleActive = async (b) => {
        const supabase = createClient();
        const { error } = await supabase.from("branches").update({ is_active: !b.is_active }).eq("id", b.id);
        if (error) {
            setSaveError(error.message);
            setConfirmBranch(null);
            return;
        }
        if (b.is_active) {
            const { error: assignmentError } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("branch_id", b.id);
            if (assignmentError) {
                setSaveError(`Branch was deactivated, but staff assignments could not be updated: ${assignmentError.message}`);
            }
        }
        await logAudit({
            branchId: b.id,
            action: "UPDATE",
            tableName: "branches",
            recordId: b.id,
            newValues: { is_active: !b.is_active },
        });
        setConfirmBranch(null);
        await loadBranches();
    };
    const openDetails = async (b) => {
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
    const addHoliday = async (e) => {
        e.preventDefault();
        if (!selectedBranch || !holidayForm.holiday_date || !holidayForm.name)
            return;
        const supabase = createClient();
        await supabase.from("holidays").insert({
            branch_id: selectedBranch.id,
            holiday_date: holidayForm.holiday_date,
            name: holidayForm.name,
        });
        setHolidayForm({ holiday_date: "", name: "" });
        openDetails(selectedBranch);
    };
    const filtered = branches.filter((b) => (statusFilter === "all" || (statusFilter === "active" ? b.is_active : !b.is_active)) &&
        (b.name.toLowerCase().includes(search.toLowerCase()) ||
        b.code.toLowerCase().includes(search.toLowerCase()) ||
        b.city.toLowerCase().includes(search.toLowerCase())));
    const activeBranches = branches.filter((branch) => branch.is_active).length;
    return (<div className="space-y-6">
      <PageHeader title="Branch & Staff Management" />

      <div className="flex justify-end">
        <div role="tablist" aria-label="Branch and staff management sections" className="grid w-full max-w-[288px] grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button type="button" role="tab" aria-selected={activeTab === "branches"} onClick={() => setActiveTab("branches")} className={`inline-flex h-10 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "branches" ? "bg-[#E0F2FE] text-[#01526D]" : "text-slate-600 hover:bg-slate-50"}`}>Branches</button>
          <button type="button" role="tab" aria-selected={activeTab === "staff"} onClick={() => setActiveTab("staff")} className={`inline-flex h-10 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "staff" ? "bg-[#E0F2FE] text-[#01526D]" : "text-slate-600 hover:bg-slate-50"}`}>Staff</button>
        </div>
      </div>

      {saveError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{saveError}</p>}

      {activeTab === "staff" ? <AdminStaffManagement /> : <>
      <PageHeader title="Branches" actions={<button onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#01526D] px-4 text-sm font-semibold text-white hover:bg-[#013F55]">
            <Plus className="h-4 w-4"/> Add New Branch
          </button>}/>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Branches</p><p className="mt-1 text-2xl font-bold text-slate-900">{branches.length}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Active Branches</p><p className="mt-1 text-2xl font-bold text-emerald-700">{activeBranches}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Inactive Branches</p><p className="mt-1 text-2xl font-bold text-slate-600">{branches.length - activeBranches}</p></div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row">
        <div className="flex flex-1 items-center gap-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400"/>
          <input type="text" placeholder="Search by branch name, code, or city..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none"/>
        </div>
        <PillSelect aria-label="Filter branches by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </PillSelect>
      </div>

      {loading ? (<LoadingState />) : filtered.length === 0 ? (<EmptyState title="No branches found" description="Adjust your search or filters, or create a branch to get started."/>) : (<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((b) => (<div key={b.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                      <Building2 className="h-5 w-5"/>
                    </div>
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">{b.code}</span>
                      <h3 className="text-sm font-bold text-slate-900">{b.name}</h3>
                    </div>
                  </div>
                  <StatusBadge status={b.is_active ? "active" : "inactive"}/>
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"/>
                    <span>{b.address}, {b.city}, {b.state} {b.pincode}</span>
                  </p>
                  {b.phone && (<p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400"/>
                      <span>{b.phone}</span>
                    </p>)}
                  {b.manager_staff_id && <p className="flex items-center gap-2"><Users className="h-3.5 w-3.5 shrink-0 text-slate-400"/><span>Manager: {branchStaff.find((staff) => staff.id === b.manager_staff_id)?.users?.full_name ?? "Assigned staff"}</span></p>}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                <button onClick={() => openDetails(b)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline">
                  <Eye className="h-3.5 w-3.5"/> View Details
                </button>
                <div className="flex items-center gap-2">
                  <button onClick={() => openEdit(b)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50" title="Edit Branch">
                    <Edit2 className="h-3.5 w-3.5"/>
                  </button>
                  <button onClick={() => setConfirmBranch(b)} className={`rounded-lg border p-1.5 ${b.is_active
                    ? "border-rose-200 text-rose-600 hover:bg-rose-50"
                    : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"}`} title={b.is_active ? "Deactivate Branch" : "Activate Branch"}>
                    <Power className="h-3.5 w-3.5"/>
                  </button>
                </div>
              </div>
            </div>))}
        </div>)}
      </>}

      {/* Add/Edit Branch Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Branch" : "Add New Branch"} maxWidth={editing ? "max-w-lg" : "max-w-3xl"}>
        <form onSubmit={handleSave} className="space-y-3">
          {saveError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{saveError}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Code *</label>
              <input required placeholder="e.g. PUN-KP" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">City *</label>
              <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Branch Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Address *</label>
            <textarea required rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">State</label>
              <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Pincode</label>
              <input value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Manager</label>
              <PillSelect value={form.manager_staff_id} onChange={(e) => setForm({ ...form, manager_staff_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Not assigned</option>
                {branchStaff.map((staff) => <option key={staff.id} value={staff.id}>{staff.users?.full_name} · {staff.designation}</option>)}
              </PillSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Status</label>
              <PillSelect value={form.is_active ? "active" : "inactive"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </PillSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Opening Time *</label>
              <input type="time" required value={form.open_time} onChange={(e) => setForm({ ...form, open_time: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Closing Time *</label>
              <input type="time" required value={form.close_time} onChange={(e) => setForm({ ...form, close_time: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          {!editing && <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Floors, Study Halls & Seats</h3>
                <p className="mt-0.5 text-xs text-slate-500">Configure the branch now, or add these later from Study Hall & Seat Management.</p>
              </div>
              <button type="button" onClick={addFloorDraft} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#01526D] bg-white px-3 py-2 text-xs font-semibold text-[#01526D] hover:bg-[#eef7f5]">
                <Plus className="h-3.5 w-3.5"/> Add Floor
              </button>
            </div>
            {facilityFloors.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">No floors added yet. Add a floor to configure study halls and seats.</p>
            ) : facilityFloors.map((floor, floorIndex) => (
              <div key={floor.key} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-800">Floor {floorIndex + 1}</h4>
                  <button type="button" onClick={() => setFacilityFloors((current) => current.filter((item) => item.key !== floor.key))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5"/> Remove Floor
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-slate-700">Floor Number *
                    <input type="number" required min="0" max="32767" step="1" value={floor.floor_number} onChange={(event) => updateFloorDraft(floor.key, { floor_number: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">Floor Name *
                    <input required maxLength={80} value={floor.name} onChange={(event) => updateFloorDraft(floor.key, { name: event.target.value })} placeholder="e.g. First Floor" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                  </label>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <h5 className="text-xs font-semibold text-slate-700">Study Halls</h5>
                    <button type="button" onClick={() => addHallDraft(floor.key)} className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#eef7f5] px-3 py-1.5 text-xs font-semibold text-[#01526D] hover:bg-[#E0F2FE]">
                      <Plus className="h-3.5 w-3.5"/> Add Study Hall
                    </button>
                  </div>
                  {floor.halls.length === 0 ? (
                    <p className="text-xs text-slate-500">Add at least one hall to this floor before creating the branch.</p>
                  ) : floor.halls.map((hall, hallIndex) => {
                    const preview = getSeatPreview(hall);
                    const seatCount = Number(hall.seat_count);
                    const startNumber = Number(hall.start_num);
                    return (
                      <div key={hall.key} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <h6 className="text-xs font-semibold text-slate-800">Study Hall {hallIndex + 1}</h6>
                          <button type="button" onClick={() => updateFloorDraft(floor.key, { halls: floor.halls.filter((item) => item.key !== hall.key) })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50">
                            <Trash2 className="h-3.5 w-3.5"/> Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-medium text-slate-700">Hall Name *
                            <input required maxLength={120} value={hall.name} onChange={(event) => updateHallDraft(floor.key, hall.key, { name: event.target.value })} placeholder="e.g. Silent Study Hall" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                          </label>
                          <label className="block text-xs font-medium text-slate-700">Number of Seats *
                            <input type="number" required min="1" max="10000" step="1" value={hall.seat_count} onChange={(event) => updateHallDraft(floor.key, hall.key, { seat_count: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/>
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                          <label className="inline-flex items-center gap-1.5 text-slate-700"><input type="checkbox" checked={hall.has_ac} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_ac: event.target.checked })}/> AC</label>
                          <label className="inline-flex items-center gap-1.5 text-slate-700"><input type="checkbox" checked={hall.has_wifi} onChange={(event) => updateHallDraft(floor.key, hall.key, { has_wifi: event.target.checked })}/> Wi-Fi</label>
                        </div>
                        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                          <div>
                            <h6 className="text-xs font-semibold text-slate-800">Seat Configuration</h6>
                            <p className="mt-0.5 text-[11px] text-slate-500">Generated seat count matches the hall capacity.</p>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <label className="block text-xs font-medium text-slate-700">Seat Prefix
                              <input maxLength={29} value={hall.prefix} onChange={(event) => updateHallDraft(floor.key, hall.key, { prefix: event.target.value })} placeholder="A-" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                            </label>
                            <label className="block text-xs font-medium text-slate-700">Starting Seat Number
                              <input type="number" required min="1" step="1" value={hall.start_num} onChange={(event) => updateHallDraft(floor.key, hall.key, { start_num: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                            </label>
                            <label className="block text-xs font-medium text-slate-700">Number of Seats to Generate
                              <input type="number" readOnly value={hall.seat_count} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"/>
                            </label>
                            <div className="space-y-1 text-xs font-medium text-slate-700">
                              <p>Seat Type</p>
                              <PillSelect aria-label="Seat Type" value={hall.seat_type} onChange={(event) => updateHallDraft(floor.key, hall.key, { seat_type: event.target.value })} className="w-full">
                                <option value="regular">Regular</option>
                                <option value="power_outlet">Power Outlet</option>
                                <option value="cabin">Cabin</option>
                              </PillSelect>
                            </div>
                          </div>
                          {preview.length > 0 && <div className="space-y-1">
                            <p className="text-[11px] font-medium text-slate-600">Seat preview</p>
                            <div className="flex flex-wrap gap-1.5">
                              {preview.map((seatNumber) => <span key={seatNumber} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">{seatNumber}</span>)}
                              {Number.isSafeInteger(seatCount) && seatCount > preview.length && Number.isSafeInteger(startNumber) && <span className="px-1 py-1 text-[11px] text-slate-500">… {seatCount - preview.length} more (ends at {hall.prefix.trim()}{startNumber + seatCount - 1})</span>}
                            </div>
                          </div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>}
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-[#01526D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#013F55] disabled:opacity-50">
              {saving ? "Saving..." : editing ? "Update Branch" : "Create Branch"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Branch Details Modal */}
      <Modal open={!!selectedBranch} onClose={() => setSelectedBranch(null)} title={selectedBranch ? `${selectedBranch.name} (${selectedBranch.code})` : "Branch Details"} maxWidth="max-w-3xl">
        {!branchDetails ? (<LoadingState label="Loading branch analytics..."/>) : (<div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Users className="h-3.5 w-3.5"/> Students</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.students.length}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><BookOpen className="h-3.5 w-3.5"/> Book Copies</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.booksCount}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><Armchair className="h-3.5 w-3.5"/> Seats</p>
                <p className="mt-1 text-lg font-bold">{branchDetails.seatsCount}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-xs text-slate-500"><IndianRupee className="h-3.5 w-3.5"/> Net</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  ₹{(branchDetails.income - branchDetails.expenses).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Users className="h-3.5 w-3.5"/> Assigned Staff
                </h4>
                <div className="space-y-1.5 rounded-lg border border-slate-200 p-3 text-xs">
                  {branchDetails.staff.length === 0 ? (<p className="text-slate-400">No staff assigned.</p>) : (branchDetails.staff.map((s) => (<div key={s.id} className="flex justify-between">
                        <span className="font-medium text-slate-800">{s.staff?.users?.full_name}</span>
                        <span className="text-slate-500">{s.staff?.designation}</span>
                      </div>)))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                  <Clock className="h-3.5 w-3.5"/> Working Timings
                </h4>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3 text-xs">
                  {branchDetails.timings.map((t) => (<div key={t.id} className="flex justify-between">
                      <span className="font-medium text-slate-700">{DAYS[t.day_of_week]}</span>
                      <span className="text-slate-500">
                        {t.is_closed ? "Closed" : `${t.open_time.slice(0, 5)} – ${t.close_time.slice(0, 5)}`}
                      </span>
                    </div>))}
                </div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <Calendar className="h-3.5 w-3.5"/> Branch Holidays
              </h4>
              <form onSubmit={addHoliday} className="mb-2 flex gap-2">
                <input type="date" required value={holidayForm.holiday_date} onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
                <input type="text" required placeholder="Holiday name (e.g. Gudi Padwa)" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"/>
                <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
                  Add
                </button>
              </form>
              <div className="space-y-1 text-xs text-slate-600">
                {branchDetails.holidays.map((h) => (<div key={h.id} className="flex justify-between rounded border border-slate-100 px-2.5 py-1.5">
                    <span className="font-medium">{h.name}</span>
                    <span>{h.holiday_date}</span>
                  </div>))}
              </div>
            </div>
          </div>)}
      </Modal>
      <ConfirmDialog
        open={!!confirmBranch}
        onClose={() => setConfirmBranch(null)}
        onConfirm={() => toggleActive(confirmBranch)}
        title={confirmBranch?.is_active ? "Deactivate branch?" : "Activate branch?"}
        message={confirmBranch?.is_active
          ? "Staff assignments to this branch will be disabled. Staff profiles and records will not be deleted."
          : "This will reactivate the branch. Staff can be assigned again from Staff Management."}
        confirmLabel={confirmBranch?.is_active ? "Deactivate branch" : "Activate branch"}
      />
    </div>);
}
