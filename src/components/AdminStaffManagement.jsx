"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Edit2, Eye, Power, Building2, IndianRupee, KeyRound, Users, UserCheck, UserX } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatCard, StatusBadge, Modal, LoadingState, EmptyState, StyledDropdown } from "@/components/ui";
const DESIGNATIONS = [
    { value: "Librarian", label: "Librarian" },
    { value: "Assistant Librarian", label: "Assistant Librarian" },
    { value: "Accounts Staff", label: "Accountant / Accounts Staff" },
    { value: "Study Hall Supervisor", label: "Receptionist / Study Hall Supervisor" },
];
export default function AdminStaffManagement() {
    const [staffList, setStaffList] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [branchFilter, setBranchFilter] = useState("all");
    const [roleFilter, setRoleFilter] = useState("all");
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [selectedStaff, setSelectedStaff] = useState(null);
    const [staffDetails, setStaffDetails] = useState(null);
    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: "",
        address: "",
        password: "",
        employee_code: "",
        designation: "Librarian",
        primary_branch_id: "",
        joining_date: new Date().toISOString().slice(0, 10),
        base_salary: "25000",
        employment_status: "active",
        assigned_branch_ids: [],
    });
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState("");
    const [actionNotice, setActionNotice] = useState("");
    const [passwordTarget, setPasswordTarget] = useState(null);
    const [adminPassword, setAdminPassword] = useState("");
    const [passwordError, setPasswordError] = useState("");
    const [passwordSaving, setPasswordSaving] = useState(false);
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [stRes, brRes] = await Promise.all([
            supabase
                .from("staff")
                .select("*, users(id, full_name, email, phone, address, is_active, auth_user_id), branches!staff_primary_branch_id_fkey(id, code, name), staff_branch_assignments(id, branch_id, is_active, branches(code, name))")
                .is("deleted_at", null)
                .order("created_at", { ascending: false }),
            supabase.from("branches").select("id, code, name, is_active").is("deleted_at", null),
        ]);
        if (stRes.error) setActionError(stRes.error.message);
        else if (brRes.error) setActionError(brRes.error.message);
        setStaffList(stRes.data ?? []);
        setBranches(brRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const openCreate = () => {
        setEditing(null);
        const defaultBranch = branches.find((branch) => branch.is_active)?.id ?? "";
        setForm({
            full_name: "",
            email: "",
            phone: "",
            address: "",
            password: "",
            employee_code: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
            designation: "Librarian",
            primary_branch_id: defaultBranch,
            joining_date: new Date().toISOString().slice(0, 10),
            base_salary: "25000",
            employment_status: "active",
            assigned_branch_ids: defaultBranch ? [defaultBranch] : [],
        });
        setShowForm(true);
    };
    const openEdit = (s) => {
        setEditing(s);
        const activeAssigns = (s.staff_branch_assignments ?? [])
            .filter((a) => a.is_active)
            .map((a) => a.branch_id);
        setForm({
            full_name: s.users?.full_name ?? "",
            email: s.users?.email ?? "",
            phone: s.users?.phone ?? "",
            address: s.users?.address ?? "",
            password: "",
            employee_code: s.employee_code,
            designation: s.designation,
            primary_branch_id: s.primary_branch_id,
            joining_date: s.joining_date,
            base_salary: String(s.base_salary),
            employment_status: s.employment_status,
            assigned_branch_ids: activeAssigns,
        });
        setShowForm(true);
    };
    const toggleBranchSelection = (bid) => {
        setForm((prev) => ({
            ...prev,
            assigned_branch_ids: prev.assigned_branch_ids.includes(bid)
                ? prev.assigned_branch_ids.filter((id) => id !== bid)
                : [...prev.assigned_branch_ids, bid],
        }));
    };
    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        setActionError("");
        setActionNotice("");
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        const { data: ownerRow, error: ownerError } = await supabase.from("users").select("id").eq("auth_user_id", user?.id).maybeSingle();
        if (ownerError || !ownerRow) {
            setActionError(ownerError?.message ?? "Could not identify the signed-in owner.");
            setSaving(false);
            return;
        }
        const primaryBranch = branches.find((branch) => branch.id === form.primary_branch_id && branch.is_active);
        if (!primaryBranch) {
            setActionError("Select an active branch for this staff member.");
            setSaving(false);
            return;
        }
        if (editing) {
            const { error: userUpdateError } = await supabase
                .from("users")
                .update({ full_name: form.full_name, phone: form.phone, address: form.address })
                .eq("id", editing.user_id);
            if (userUpdateError) {
                setActionError(userUpdateError.message);
                setSaving(false);
                return;
            }
            const { error: staffUpdateError } = await supabase
                .from("staff")
                .update({
                primary_branch_id: form.primary_branch_id,
                designation: form.designation,
                joining_date: form.joining_date,
                base_salary: Number(form.base_salary),
                employment_status: form.employment_status,
            })
                .eq("id", editing.id);
            if (staffUpdateError) {
            setActionError(staffUpdateError.message);
            setSaving(false);
            return;
            }
            // Sync branch assignments
            const { error: assignmentResetError } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("staff_id", editing.id);
            if (assignmentResetError) {
            setActionError(assignmentResetError.message);
            setSaving(false);
            return;
            }
            const activeBranchIds = new Set(branches.filter((branch) => branch.is_active).map((branch) => branch.id));
            const uniqueBranches = Array.from(new Set([form.primary_branch_id, ...form.assigned_branch_ids.filter((id) => activeBranchIds.has(id))]));
            for (const bid of uniqueBranches) {
            const { error } = await supabase.from("staff_branch_assignments").upsert({
                    staff_id: editing.id,
                    branch_id: bid,
                    assigned_by: ownerRow?.id,
                    is_primary: bid === form.primary_branch_id,
                    assigned_from: new Date().toISOString().slice(0, 10),
                    is_active: true,
                }, { onConflict: "staff_id,branch_id,assigned_from" });
                if (error) {
                    setActionError(error.message);
                    setSaving(false);
                    return;
                }
            }
            await logAudit({ branchId: form.primary_branch_id, action: "UPDATE", tableName: "staff", recordId: editing.id });
        }
        else {
            const { data: newUser, error: userInsertError } = await supabase
                .from("users")
                .insert({ full_name: form.full_name, email: form.email, phone: form.phone, address: form.address })
                .select()
                .single();
            if (userInsertError || !newUser) {
                setActionError(userInsertError?.message ?? "Could not create the staff user.");
                setSaving(false);
                return;
            }
            const { data: staffRole, error: staffRoleError } = await supabase.from("roles").select("id").eq("code", "staff").single();
            if (staffRoleError || !staffRole) {
                const { error: cleanupError } = await supabase.from("users").delete().eq("id", newUser.id);
                setActionError(cleanupError
                    ? `${staffRoleError?.message ?? "Staff role is unavailable."} User cleanup also failed: ${cleanupError.message}`
                    : staffRoleError?.message ?? "Staff role is unavailable.");
                setSaving(false);
                return;
            }
            const { error: roleInsertError } = await supabase.from("user_roles").insert({
                user_id: newUser.id,
                role_id: staffRole.id,
                assigned_by: ownerRow.id,
            });
            if (roleInsertError) {
                const { error: cleanupError } = await supabase.from("users").delete().eq("id", newUser.id);
                setActionError(cleanupError
                    ? `${roleInsertError.message} User cleanup also failed: ${cleanupError.message}`
                    : roleInsertError.message);
                setSaving(false);
                return;
            }
            const { data: createdStaff, error: staffInsertError } = await supabase
                .from("staff")
                .insert({
                user_id: newUser.id,
                primary_branch_id: form.primary_branch_id,
                employee_code: form.employee_code,
                designation: form.designation,
                joining_date: form.joining_date,
                base_salary: Number(form.base_salary),
                employment_status: form.employment_status,
            })
                .select()
                .single();
            if (staffInsertError || !createdStaff) {
                const { error: cleanupError } = await supabase.from("users").delete().eq("id", newUser.id);
                setActionError(cleanupError
                    ? `${staffInsertError?.message ?? "Could not create the staff profile."} User cleanup also failed: ${cleanupError.message}`
                    : staffInsertError?.message ?? "Could not create the staff profile.");
                setSaving(false);
                return;
            }
            const activeBranchIds = new Set(branches.filter((branch) => branch.is_active).map((branch) => branch.id));
            const uniqueBranches = Array.from(new Set([form.primary_branch_id, ...form.assigned_branch_ids.filter((id) => activeBranchIds.has(id))]));
            for (const bid of uniqueBranches) {
                const { error: assignmentError } = await supabase.from("staff_branch_assignments").insert({
                    staff_id: createdStaff.id,
                    branch_id: bid,
                    assigned_by: ownerRow.id,
                    is_primary: bid === form.primary_branch_id,
                    is_active: true,
                });
                if (assignmentError) {
                    const { error: staffCleanupError } = await supabase.from("staff").delete().eq("id", createdStaff.id);
                    const { error: userCleanupError } = await supabase.from("users").delete().eq("id", newUser.id);
                    const cleanupError = staffCleanupError ?? userCleanupError;
                    setActionError(cleanupError
                        ? `${assignmentError.message} Cleanup also failed: ${cleanupError.message}`
                        : assignmentError.message);
                    setSaving(false);
                    return;
                }
            }
            await logAudit({ branchId: form.primary_branch_id, action: "INSERT", tableName: "staff", recordId: createdStaff.id });
            try {
                const response = await fetch("/api/admin/staff-password-setup", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ staffId: createdStaff.id, password: form.password }),
                });
                const result = await response.json();
                if (!response.ok) {
                    throw new Error(result.error ?? "Staff profile created, but the login could not be set up.");
                }
                setActionNotice("Staff profile created. " + result.message);
            } catch (error) {
                setActionError(error.message ?? "Staff profile created, but the login could not be set up.");
            }
        }
        setSaving(false);
        setShowForm(false);
        setForm((current) => ({ ...current, password: "" }));
        await loadData();
    };
    const openPasswordSetup = (staff) => {
        setPasswordTarget(staff);
        setAdminPassword("");
        setPasswordError("");
    };
    const handleSetPassword = async (event) => {
        event.preventDefault();
        setPasswordError("");
        if (adminPassword.length < 8 || adminPassword.length > 72) {
            setPasswordError("Use a password between 8 and 72 characters.");
            return;
        }

        setPasswordSaving(true);
        try {
            const response = await fetch("/api/admin/staff-password-setup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ staffId: passwordTarget.id, password: adminPassword }),
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error ?? "Unable to set this staff password.");
            }
            setPasswordTarget(null);
            setAdminPassword("");
            setActionError("");
            setActionNotice(result.message);
            await loadData();
        } catch (error) {
            setPasswordError(error.message ?? "Unable to set this staff password.");
        } finally {
            setPasswordSaving(false);
        }
    };
    const toggleStatus = async (s) => {
        const supabase = createClient();
        const nextActive = !s.users?.is_active;
        if (!window.confirm(`${nextActive ? "Activate" : "Deactivate"} ${s.users?.full_name ?? "this staff member"}? Their profile and history will be retained.`)) return;
        const { error: userError } = await supabase.from("users").update({ is_active: nextActive }).eq("id", s.user_id);
        if (userError) {
            setActionError(userError.message);
            return;
        }
        const { error: staffError } = await supabase
            .from("staff")
            .update({ employment_status: nextActive ? "active" : "terminated" })
            .eq("id", s.id);
        if (staffError) {
            setActionError(staffError.message);
            return;
        }
        if (!nextActive) {
            const { error } = await supabase.from("staff_branch_assignments").update({ is_active: false }).eq("staff_id", s.id);
            if (error) {
                setActionError(error.message);
                return;
            }
        } else {
            const activeBranchIds = branches.filter((branch) => branch.is_active).map((branch) => branch.id);
            if (activeBranchIds.length > 0) {
                const { error } = await supabase.from("staff_branch_assignments").update({ is_active: true }).eq("staff_id", s.id).in("branch_id", activeBranchIds);
                if (error) {
                    setActionError(error.message);
                    return;
                }
            }
        }
        await logAudit({ branchId: s.primary_branch_id, action: "UPDATE", tableName: "staff", recordId: s.id, newValues: { is_active: nextActive } });
        loadData();
    };
    const openProfile = async (s) => {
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
        const matchesQuery = (s.users?.full_name ?? "").toLowerCase().includes(q) ||
            (s.employee_code ?? "").toLowerCase().includes(q) ||
            (s.users?.phone ?? "").toLowerCase().includes(q);
        const matchesBranch = branchFilter === "all" ||
            (s.staff_branch_assignments ?? []).some((assignment) => assignment.is_active && assignment.branch_id === branchFilter);
        const matchesRole = roleFilter === "all" || s.designation === roleFilter;
        return matchesQuery && matchesBranch && matchesRole;
    });
    const activeStaffCount = staffList.filter((staff) => staff.users?.is_active && staff.employment_status === "active").length;
    const inactiveStaffCount = staffList.length - activeStaffCount;
    const designations = Array.from(new Set(staffList.map((staff) => staff.designation).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    return (<div className="space-y-6">
      <PageHeader title="Staff" actions={<button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-[#0B3D33] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#082f28]">
            <Plus className="h-4 w-4"/> Add Staff
          </button>}/>
      {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{actionError}</p>}
      {actionNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{actionNotice}</p>}

      <div className="grid max-w-[820px] grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard title="Total Staff" value={staffList.length} icon={Users} dashboardStyle/>
        <StatCard title="Active Staff" value={activeStaffCount} icon={UserCheck} dashboardStyle/>
        <StatCard title="Inactive Staff" value={inactiveStaffCount} icon={UserX} dashboardStyle/>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-[#dcefed] bg-white p-3 shadow-[0_3px_12px_rgba(15,118,110,0.05)] sm:flex-row sm:items-center">
        <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#e1efed] bg-[#f7fbfb] px-3">
          <Search className="h-4 w-4 shrink-0 text-[#0f938d]"/>
          <input type="text" placeholder="Search by staff name, employee code, or phone..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full bg-transparent text-sm text-[#173c50] placeholder:text-[#7b929a] focus:outline-none"/>
        </div>
        <StyledDropdown
          label="Filter staff by branch"
          value={branchFilter}
          onChange={setBranchFilter}
          className="w-full sm:w-[260px]"
          options={[
            { value: "all", label: "All Branches" },
            ...branches.filter((branch) => branch.is_active).map((branch) => ({
              value: branch.id,
              label: `${branch.code} — ${branch.name}`,
            })),
          ]}
        />
        <StyledDropdown
          label="Filter staff by role"
          value={roleFilter}
          onChange={setRoleFilter}
          className="w-full sm:w-[150px]"
          options={[
            { value: "all", label: "All Roles" },
            ...designations.map((designation) => ({ value: designation, label: designation })),
          ]}
        />
      </div>

      {loading ? (<LoadingState />) : filtered.length === 0 ? (<EmptyState title="No staff found" description="Add staff members and assign them to branches."/>) : (<div className="overflow-x-auto rounded-2xl border border-[#dcefed] bg-white shadow-[0_5px_18px_rgba(15,118,110,0.06)]">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-[#e7f7f5] text-xs font-semibold uppercase text-[#526f78]">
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
            <tbody className="divide-y divide-[#eaf2f1]">
              {filtered.map((s) => (<tr key={s.id} className="transition-colors hover:bg-[#f4fbfa]">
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
                    .filter((a) => a.is_active)
                    .map((a) => (<span key={a.id} className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            <Building2 className="h-3 w-3"/> {a.branches?.code}
                          </span>))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">₹{Number(s.base_salary).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.joining_date}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.users?.is_active ? s.employment_status : "inactive"}/>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {s.users?.is_active && s.employment_status === "active" && <button onClick={() => openPasswordSetup(s)} className="inline-flex items-center gap-1 rounded-lg bg-[#0B3D33] px-2 py-1.5 text-xs font-medium text-white transition hover:bg-[#082f28]" title="Set staff login password">
                        <KeyRound className="h-3.5 w-3.5"/> {s.users?.auth_user_id ? "Change password" : "Set password"}
                      </button>}
                      <button onClick={() => openProfile(s)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="View Profile">
                        <Eye className="h-3.5 w-3.5"/>
                      </button>
                      <button onClick={() => openEdit(s)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Edit">
                        <Edit2 className="h-3.5 w-3.5"/>
                      </button>
                      <button onClick={() => toggleStatus(s)} className={`rounded-lg border p-1.5 ${s.users?.is_active ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"}`} title={s.users?.is_active ? "Deactivate" : "Activate"}>
                        <Power className="h-3.5 w-3.5"/>
                      </button>
                    </div>
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      {/* Add/Edit Staff Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Staff Member" : "Add Staff Member"}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Address</label>
              <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employee Code *</label>
              <input required disabled={!!editing} value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"/>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email *</label>
              <input required type="email" disabled={!!editing} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          {!editing && <label className="block text-xs font-medium text-slate-700">
            Initial password *
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="At least 8 characters"
            />
            <span className="mt-1 block font-normal text-slate-500">The Owner sets this password. Supabase Auth stores it securely, not the staff profile.</span>
          </label>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role / Designation *</label>
              <select value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {DESIGNATIONS.map((d) => (<option key={d.value} value={d.value}>{d.label}</option>))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Primary Branch *</label>
              <select required value={form.primary_branch_id} onChange={(e) => setForm({ ...form, primary_branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {branches.filter((b) => b.is_active || (editing && (b.id === form.primary_branch_id || form.assigned_branch_ids.includes(b.id)))).map((b) => (<option key={b.id} value={b.id}>{b.code} — {b.name}{b.is_active ? "" : " (Inactive)"}</option>))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Joining Date *</label>
              <input type="date" required value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Base Salary (₹) *</label>
              <input type="number" required min="0" value={form.base_salary} onChange={(e) => setForm({ ...form, base_salary: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Employment Status *</label>
            <select required value={form.employment_status} onChange={(e) => setForm({ ...form, employment_status: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="active">Active</option>
              <option value="on_leave">On leave</option>
              <option value="resigned">Resigned</option>
              <option value="terminated">Terminated</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Authorized Branches</label>
            <div className="flex flex-wrap gap-2">
              {branches.filter((b) => b.is_active || (editing && form.assigned_branch_ids.includes(b.id))).map((b) => (<label key={b.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <input type="checkbox" checked={form.assigned_branch_ids.includes(b.id) || form.primary_branch_id === b.id} onChange={() => toggleBranchSelection(b.id)}/>
                  <span>{b.code}</span>
                </label>))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-[#0B3D33] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#082f28] disabled:opacity-50">
              {saving ? "Saving..." : editing ? "Update Staff" : "Create Staff"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!passwordTarget} onClose={() => setPasswordTarget(null)} title={`Set password${passwordTarget ? ` for ${passwordTarget.users?.full_name}` : ""}`} maxWidth="max-w-md">
        <form onSubmit={handleSetPassword} className="space-y-4">
          <p className="text-sm text-slate-600">
            Set a password for <strong>{passwordTarget?.users?.email}</strong>. The staff member will sign in with this email and password.
          </p>
          {passwordError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{passwordError}</p>}
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              placeholder="At least 8 characters"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPasswordTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={passwordSaving} className="rounded-lg bg-[#0B3D33] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#082f28] disabled:opacity-50">
              {passwordSaving ? "Saving..." : "Save password"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Staff Profile Modal */}
      <Modal open={!!selectedStaff} onClose={() => setSelectedStaff(null)} title={selectedStaff?.users?.full_name ?? "Staff Profile"} maxWidth="max-w-2xl">
        {!staffDetails ? (<LoadingState />) : (<div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div><span className="text-slate-500">Employee Code:</span> <strong>{selectedStaff.employee_code}</strong></div>
              <div><span className="text-slate-500">Designation:</span> <strong>{selectedStaff.designation}</strong></div>
              <div><span className="text-slate-500">Email:</span> <strong>{selectedStaff.users?.email}</strong></div>
              <div><span className="text-slate-500">Mobile:</span> <strong>{selectedStaff.users?.phone || "—"}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">Address:</span> <strong>{selectedStaff.users?.address || "—"}</strong></div>
              <div><span className="text-slate-500">Base Salary:</span> <strong>₹{Number(selectedStaff.base_salary).toLocaleString("en-IN")}</strong></div>
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                <IndianRupee className="h-3.5 w-3.5"/> Salary History
              </h4>
              {staffDetails.salaries.length === 0 ? (<p className="text-xs text-slate-400">No salary records generated yet.</p>) : (<div className="space-y-1 text-xs">
                  {staffDetails.salaries.map((sal) => (<div key={sal.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                      <span>{sal.salary_month}</span>
                      <span className="font-semibold">₹{Number(sal.net_amount).toLocaleString("en-IN")}</span>
                      <StatusBadge status={sal.payment_status}/>
                    </div>))}
                </div>)}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">Recent Attendance</h4>
              {staffDetails.attendance.length === 0 ? (<p className="text-xs text-slate-400">No attendance logs yet.</p>) : (<div className="space-y-1 text-xs">
                  {staffDetails.attendance.map((a) => (<div key={a.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                      <span>{a.attendance_date} ({a.branches?.code})</span>
                      <StatusBadge status={a.status}/>
                    </div>))}
                </div>)}
            </div>
          </div>)}
      </Modal>
    </div>);
}
