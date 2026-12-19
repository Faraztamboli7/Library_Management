"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, LockKeyhole, Wrench, Users, Layers } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, StyledDropdown } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";

const LOCKER_STYLES = {
    available: "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-700 hover:bg-emerald-700",
    occupied: "border-rose-600 bg-rose-600 text-white",
    reserved: "border-amber-400 bg-amber-400 text-white",
    booked: "border-amber-400 bg-amber-400 text-white",
    maintenance: "border-slate-400 bg-slate-400 text-white",
};

export default function LockersPage() {
    const [lockers, setLockers] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [branches, setBranches] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [branchFilter, setBranchFilter] = useState("all");
    const [selectedLocker, setSelectedLocker] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showAllocModal, setShowAllocModal] = useState(false);
    const [lockerForm, setLockerForm] = useState({ branch_id: "", locker_number: "", size: "medium", monthly_fee: "300" });
    const [allocForm, setAllocForm] = useState({ locker_id: "", student_id: "", start_date: new Date().toISOString().slice(0, 10), end_date: "" });

    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [lkRes, alRes, brRes, stRes] = await Promise.all([
            supabase.from("lockers").select("*, branches(id, code, name)").is("deleted_at", null).order("locker_number"),
            supabase.from("locker_allocations").select("*, lockers(locker_number, monthly_fee, size), branches(id, code, name), students(enrollment_no, users(full_name, phone))").order("created_at", { ascending: false }),
            supabase.from("branches").select("id, code, name").is("deleted_at", null).eq("is_active", true).order("code"),
            supabase.from("students").select("id, enrollment_no, branch_id, users(full_name)").is("deleted_at", null).eq("status", "approved"),
        ]);
        setLockers(lkRes.data ?? []);
        setAllocations(alRes.data ?? []);
        const brs = brRes.data ?? [];
        setBranches(brs);
        setStudents(stRes.data ?? []);
        if (brs.length > 0 && !lockerForm.branch_id) {
            setLockerForm((form) => ({ ...form, branch_id: brs[0].id }));
        }
        setLoading(false);
    }, [lockerForm.branch_id]);

    useEffect(() => { loadData(); }, [loadData]);

    const activeAllocationByLockerId = new Map();
    allocations.forEach((allocation) => {
        if (allocation.status === "active" && !activeAllocationByLockerId.has(allocation.locker_id)) {
            activeAllocationByLockerId.set(allocation.locker_id, allocation);
        }
    });

    const relevantBranches = branches.filter((branch) => branchFilter === "all" || branch.id === branchFilter);
    const relevantLockers = lockers.filter((locker) => branchFilter === "all" || locker.branch_id === branchFilter);
    const filteredAllocations = allocations.filter((allocation) => branchFilter === "all" || allocation.branch_id === branchFilter);
    const availableCount = relevantLockers.filter((locker) => locker.status === "available").length;
    const occupiedCount = relevantLockers.filter((locker) => locker.status === "occupied").length;
    const maintenanceCount = relevantLockers.filter((locker) => locker.status === "maintenance").length;
    const selectedAllocation = selectedLocker ? activeAllocationByLockerId.get(selectedLocker.id) : null;

    useEffect(() => {
        if (loading) return;
        const visible = [...relevantLockers].sort((a, b) => String(a.locker_number).localeCompare(String(b.locker_number), undefined, { numeric: true }));
        if (!visible.length) {
            setSelectedLocker(null);
        } else if (!selectedLocker || !visible.some((locker) => locker.id === selectedLocker.id)) {
            setSelectedLocker(visible[0]);
        }
    }, [loading, branchFilter, lockers]);

    const addLocker = async (event) => {
        event.preventDefault();
        const supabase = createClient();
        const { data } = await supabase.from("lockers").insert({
            branch_id: lockerForm.branch_id,
            locker_number: lockerForm.locker_number,
            size: lockerForm.size,
            monthly_fee: Number(lockerForm.monthly_fee),
        }).select().single();
        if (data) await logAudit({ branchId: lockerForm.branch_id, action: "INSERT", tableName: "lockers", recordId: data.id });
        setShowAddModal(false);
        loadData();
    };

    const openAllocate = (locker = null) => {
        setAllocForm((form) => ({ ...form, locker_id: locker?.id ?? "" }));
        setShowAllocModal(true);
    };

    const allocateLocker = async (event) => {
        event.preventDefault();
        const supabase = createClient();
        const locker = lockers.find((item) => item.id === allocForm.locker_id);
        if (!locker) return;
        await supabase.from("locker_allocations").insert({
            branch_id: locker.branch_id,
            locker_id: locker.id,
            student_id: allocForm.student_id,
            start_date: allocForm.start_date,
            end_date: allocForm.end_date,
            status: "active",
        });
        await supabase.from("lockers").update({ status: "occupied" }).eq("id", locker.id);
        setShowAllocModal(false);
        loadData();
    };

    const vacateLocker = async (allocation) => {
        const supabase = createClient();
        await supabase.from("locker_allocations").update({ status: "vacated" }).eq("id", allocation.id);
        await supabase.from("lockers").update({ status: "available" }).eq("id", allocation.locker_id);
        setSelectedLocker(null);
        loadData();
    };

    const toggleMaintenance = async (locker) => {
        const supabase = createClient();
        await supabase.from("lockers").update({ status: locker.status === "maintenance" ? "available" : "maintenance" }).eq("id", locker.id);
        setSelectedLocker(null);
        loadData();
    };

    const pillClass = (selected) => `shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b6b57] ${
        selected ? "border-[#0b3d33] bg-[#0b3d33] text-white shadow-sm" : "border-[#dce8e4] bg-white text-[#526b65] hover:border-[#a9c9bc] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"
    }`;

    return (
        <div className="locker-management-page space-y-5">
            <PageHeader title="Locker Management" description="Branch-wise locker availability and allocation monitoring" dashboardStyle actions={
                <div className="flex flex-wrap gap-2">
                    <button onClick={() => openAllocate()} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]"><KeyRound className="h-4 w-4"/> Allocate Locker</button>
                </div>
            } />

            <section aria-label="Branch selection" className="rounded-2xl border border-[#dce8e4] bg-transparent p-2 shadow-none sm:p-3">
                <h2 className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#526b65]">Branches</h2>
                <div className="flex flex-nowrap gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
                    <button type="button" aria-pressed={branchFilter === "all"} onClick={() => setBranchFilter("all")} className={`${pillClass(branchFilter === "all")} !py-1`}>All Branches <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${branchFilter === "all" ? "bg-white/20" : "bg-slate-100"}`}>{branches.length}</span></button>
                    {branches.map((branch) => <button key={branch.id} type="button" aria-pressed={branchFilter === branch.id} onClick={() => setBranchFilter(branch.id)} className={`${pillClass(branchFilter === branch.id)} !py-1`} title={`${branch.name} · ${branch.code}`}>{branch.name}</button>)}
                </div>
            </section>

            <section aria-label="Locker availability summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <DashboardKpiCard title="Total Lockers" value={loading ? "—" : relevantLockers.length} subtitle={branchFilter === "all" ? "Across all branches" : "In selected branch"} icon={Layers} tone="blue" />
                <DashboardKpiCard title="Available Lockers" value={loading ? "—" : availableCount} subtitle="Open for allocation" icon={LockKeyhole} tone="teal" />
                <DashboardKpiCard title="Occupied Lockers" value={loading ? "—" : occupiedCount} subtitle="Currently assigned" icon={Users} tone="mint" />
                <DashboardKpiCard title="Maintenance Lockers" value={loading ? "—" : maintenanceCount} subtitle="Unavailable" icon={Wrench} tone="amber" />
            </section>

            <div className="flex w-fit max-w-full flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-[#dce8e4] bg-white px-4 py-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
                <p className="text-xs font-semibold text-[#405e55]">Locker availability</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {[
                        ["Available", "bg-emerald-600"],
                        ["Occupied", "bg-rose-600"],
                        ["Maintenance", "bg-slate-400"],
                    ].map(([label, color]) => (
                        <span key={label} className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500">
                            <span className={`h-2.5 w-2.5 rounded-sm ${color}`} />
                            {label}
                        </span>
                    ))}
                </div>
            </div>

            {loading ? <LoadingState /> : relevantBranches.length === 0 ? <EmptyState title="No branches found" /> : (
                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
                    <div className="min-w-0 space-y-4">
                        {relevantBranches.map((branch) => {
                            const branchLockers = lockers.filter((locker) => locker.branch_id === branch.id).sort((a, b) => String(a.locker_number).localeCompare(String(b.locker_number), undefined, { numeric: true }));
                            return (
                                <section key={branch.id} className="overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.05)]">
                                    <header className="flex items-center justify-between border-b border-[#e8efec] bg-[#f7fbf9] px-4 py-3">
                                        <div><p className="text-sm font-semibold text-[#102a43]">{branch.name}</p><p className="text-[10px] text-slate-500">{branch.code}</p></div>
                                        <span className="rounded-full border border-[#dce8e4] bg-white px-2.5 py-1 text-[10px] text-[#526b65]">{branchLockers.length} lockers</span>
                                    </header>
                                    <div className="p-4">
                                        {branchLockers.length === 0 ? <p className="py-5 text-center text-xs text-slate-400">No lockers configured in this branch.</p> : (
                                            <div className="flex flex-wrap justify-center gap-2">
                                                {branchLockers.map((locker) => (
                                                    <button key={locker.id} type="button" onClick={() => setSelectedLocker(locker)} aria-pressed={selectedLocker?.id === locker.id}
                                                        title={`${locker.locker_number} · ${locker.status}`}
                                                        className={`relative flex h-10 min-w-12 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold tabular-nums transition ${LOCKER_STYLES[locker.status] ?? LOCKER_STYLES.available} ${selectedLocker?.id === locker.id ? "ring-2 ring-[#0b6b57] ring-offset-2" : ""}`}>
                                                        {locker.locker_number}
                                                        {["occupied", "reserved", "booked", "maintenance"].includes(locker.status) && (
                                                            <span
                                                                aria-hidden="true"
                                                                className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ring-1 ring-white ${
                                                                    locker.status === "occupied"
                                                                        ? "bg-rose-900"
                                                                        : ["reserved", "booked"].includes(locker.status)
                                                                            ? "bg-amber-800"
                                                                            : "bg-slate-700"
                                                                }`}
                                                            />
                                                        )}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </section>
                            );
                        })}
                    </div>

                    <aside className="overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.06)] xl:sticky xl:top-4">
                        <header className="border-b border-[#e8efec] bg-[#fbfdfc] px-4 py-4"><h2 className="text-sm font-semibold text-[#102a43]">{selectedLocker ? `Locker ${selectedLocker.locker_number}` : "Locker Details"}</h2></header>
                        {selectedLocker ? (
                            <div className="space-y-4 p-4 text-xs">
                                <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#f3f8f6] p-3">
                                    <div><span className="text-slate-500">Branch:</span><strong className="block">{selectedLocker.branches?.name ?? branches.find((branch) => branch.id === selectedLocker.branch_id)?.name}</strong></div>
                                    <div><span className="text-slate-500">Locker Size:</span><strong className="block capitalize">{selectedLocker.size}</strong></div>
                                    <div><span className="text-slate-500">Monthly Fee:</span><strong className="block">₹{selectedLocker.monthly_fee}</strong></div>
                                    <div><span className="text-slate-500">Status:</span><div className="mt-0.5"><StatusBadge status={selectedLocker.status}/></div></div>
                                </div>
                                {selectedAllocation ? (
                                    <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                                        <p className="font-semibold text-slate-800">Assigned Student Details</p>
                                        <p>Student: <strong>{selectedAllocation.students?.users?.full_name}</strong> ({selectedAllocation.students?.enrollment_no})</p>
                                        <p>Allocation Date: <strong>{selectedAllocation.start_date}</strong></p>
                                        <p>Expected Return Date: <strong>{selectedAllocation.end_date}</strong></p>
                                        <div className="flex justify-end pt-2"><button onClick={() => vacateLocker(selectedAllocation)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Vacate Locker</button></div>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-slate-500">{selectedLocker.status === "available" ? "No student is assigned to this locker." : "No active allocation for this locker."}</p>
                                        {selectedLocker.status === "available" && <button onClick={() => openAllocate(selectedLocker)} className="w-full rounded-lg bg-[#0b3d33] px-3 py-2 text-xs font-semibold text-white">Allocate Locker</button>}
                                    </div>
                                )}
                                <div className="flex justify-end">
                                    <button onClick={() => toggleMaintenance(selectedLocker)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Wrench className="h-3.5 w-3.5"/>{selectedLocker.status === "maintenance" ? "Mark Available" : "Mark Maintenance"}</button>
                                </div>
                            </div>
                        ) : <div className="flex flex-col items-center px-5 py-8 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e9f4ef] text-[#0b6b57]"><LockKeyhole className="h-5 w-5"/></span><p className="mt-3 text-sm font-semibold">Choose a locker</p><p className="mt-1 text-xs text-slate-500">Select a locker to view its details.</p></div>}
                    </aside>
                </div>
            )}

            <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Locker" maxWidth="max-w-sm">
                <form onSubmit={addLocker} className="space-y-4 text-sm">
                    <div><label className="mb-1 block text-xs font-medium">Branch *</label><StyledDropdown label="Branch" required value={lockerForm.branch_id} onChange={(value) => setLockerForm({ ...lockerForm, branch_id: value })} className="w-full" options={branches.map((branch) => ({ value: branch.id, label: `${branch.code} — ${branch.name}` }))}/></div>
                    <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-medium">Locker # *</label><input required value={lockerForm.locker_number} onChange={(event) => setLockerForm({ ...lockerForm, locker_number: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div><div><label className="mb-1 block text-xs font-medium">Monthly Fee (₹)</label><input type="number" required value={lockerForm.monthly_fee} onChange={(event) => setLockerForm({ ...lockerForm, monthly_fee: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div></div>
                    <div><label className="mb-1 block text-xs font-medium">Size</label><StyledDropdown label="Size" value={lockerForm.size} onChange={(value) => setLockerForm({ ...lockerForm, size: value })} className="w-full" options={[{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }]}/></div>
                    <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowAddModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button><button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white">Save Locker</button></div>
                </form>
            </Modal>

            <Modal open={showAllocModal} onClose={() => setShowAllocModal(false)} title="Allocate Locker" maxWidth="max-w-sm">
                <form onSubmit={allocateLocker} className="space-y-4 text-sm">
                    <div><label className="mb-1 block text-xs font-medium">Available Locker *</label><StyledDropdown label="Available Locker" required value={allocForm.locker_id} onChange={(value) => setAllocForm({ ...allocForm, locker_id: value })} className="w-full" options={[{ value: "", label: "Select Locker..." }, ...lockers.filter((locker) => locker.status === "available").map((locker) => ({ value: locker.id, label: `${locker.branches?.code ?? ""} — ${locker.locker_number} (₹${locker.monthly_fee})` }))]}/></div>
                    <div><label className="mb-1 block text-xs font-medium">Student *</label><StyledDropdown label="Student" required value={allocForm.student_id} onChange={(value) => setAllocForm({ ...allocForm, student_id: value })} className="w-full" options={[{ value: "", label: "Select Student..." }, ...students.map((student) => ({ value: student.id, label: `${student.users?.full_name} (${student.enrollment_no})` }))]}/></div>
                    <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-medium">Start Date *</label><input type="date" required value={allocForm.start_date} onChange={(event) => setAllocForm({ ...allocForm, start_date: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div><div><label className="mb-1 block text-xs font-medium">End Date *</label><input type="date" required value={allocForm.end_date} onChange={(event) => setAllocForm({ ...allocForm, end_date: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/></div></div>
                    <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowAllocModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button><button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white">Allocate</button></div>
                </form>
            </Modal>
        </div>
    );
}
