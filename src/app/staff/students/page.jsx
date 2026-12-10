"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Eye, Edit2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";
export default function StaffStudentsPage() {
    const { branchId } = useStaffContext();
    const [students, setStudents] = useState([]);
    const [batches, setBatches] = useState([]);
    const [plans, setPlans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [batchFilter, setBatchFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [profile, setProfile] = useState(null);
    const [formError, setFormError] = useState("");
    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: "",
        enrollment_no: "",
        batch_id: "",
        target_exam: "MPSC Rajyaseva",
        gender: "male",
        address: "",
        guardian_name: "",
        guardian_phone: "",
        requested_plan_id: "",
        doc_type: "aadhaar",
        doc_url: "",
    });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [stRes, btRes, plRes] = await Promise.all([
            supabase
                .from("students")
                .select("*, users(full_name, email, phone), batches(id, name), memberships(status, end_date, membership_plans(name))")
                .eq("branch_id", branchId)
                .is("deleted_at", null)
                .order("created_at", { ascending: false }),
            supabase.from("batches").select("*").eq("branch_id", branchId).eq("is_active", true),
            supabase.from("membership_plans").select("*").eq("is_active", true).is("deleted_at", null),
        ]);
        setStudents(stRes.data ?? []);
        setBatches(btRes.data ?? []);
        setPlans(plRes.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const openRegister = () => {
        setEditing(null);
        setForm({
            full_name: "",
            email: "",
            phone: "",
            enrollment_no: `SAH-${Math.floor(10000 + Math.random() * 90000)}`,
            batch_id: batches[0]?.id ?? "",
            target_exam: "MPSC Rajyaseva",
            gender: "male",
            address: "",
            guardian_name: "",
            guardian_phone: "",
            requested_plan_id: plans[0]?.id ?? "",
            doc_type: "aadhaar",
            doc_url: "",
        });
        setShowForm(true);
    };
    const openEdit = (s) => {
        setEditing(s);
        setForm({
            full_name: s.users?.full_name ?? "",
            email: s.users?.email ?? "",
            phone: s.users?.phone ?? "",
            enrollment_no: s.enrollment_no,
            batch_id: s.batch_id ?? "",
            target_exam: s.target_exam,
            gender: s.gender ?? "male",
            address: s.address ?? "",
            guardian_name: s.guardian_name ?? "",
            guardian_phone: s.guardian_phone ?? "",
            requested_plan_id: "",
            doc_type: "aadhaar",
            doc_url: "",
        });
        setShowForm(true);
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        const supabase = createClient();
        if (editing) {
            const { error: uErr } = await supabase.from("users").update({ full_name: form.full_name, phone: form.phone }).eq("id", editing.user_id);
            if (uErr) { setFormError(uErr.message); return; }
            const { error: sErr } = await supabase
                .from("students")
                .update({
                batch_id: form.batch_id || null,
                target_exam: form.target_exam,
                gender: form.gender,
                address: form.address,
                guardian_name: form.guardian_name,
                guardian_phone: form.guardian_phone,
            })
                .eq("id", editing.id);
            if (sErr) { setFormError(sErr.message); return; }
            await logAudit({ branchId, action: "UPDATE", tableName: "students", recordId: editing.id });
        }
        else {
            const { data: u, error: uErr } = await supabase
                .from("users")
                .insert({ full_name: form.full_name, email: form.email, phone: form.phone })
                .select()
                .single();
            if (uErr || !u) {
                setFormError(uErr?.message ?? "Failed to create student user account (check RLS policies).");
                return;
            }
            const { data: stuRole } = await supabase.from("roles").select("id").eq("code", "student").single();
            if (stuRole) {
                const { error: urErr } = await supabase.from("user_roles").insert({ user_id: u.id, role_id: stuRole.id });
                if (urErr) { setFormError(urErr.message); return; }
            }
            const { data: stu, error: sErr } = await supabase
                .from("students")
                .insert({
                user_id: u.id,
                branch_id: branchId,
                batch_id: form.batch_id || null,
                enrollment_no: form.enrollment_no,
                gender: form.gender,
                address: form.address,
                guardian_name: form.guardian_name,
                guardian_phone: form.guardian_phone,
                target_exam: form.target_exam,
                status: "pending",
            })
                .select()
                .single();
            if (sErr || !stu) {
                setFormError(sErr?.message ?? "Failed to create student record.");
                return;
            }
            if (form.doc_url) {
                await supabase.from("student_documents").insert({
                    student_id: stu.id,
                    branch_id: branchId,
                    document_type: form.doc_type,
                    file_url: form.doc_url,
                });
            }
            const { error: reqErr } = await supabase.from("student_registration_requests").insert({
                student_id: stu.id,
                branch_id: branchId,
                requested_plan_id: form.requested_plan_id || null,
                status: "pending",
            });
            if (reqErr) {
                setFormError(reqErr.message);
                return;
            }
            await logAudit({ branchId, action: "INSERT", tableName: "students", recordId: stu.id });
        }
        setShowForm(false);
        loadData();
    };
    const openProfile = async (s) => {
        setSelectedStudent(s);
        setProfile(null);
        const supabase = createClient();
        const [d, m, a, b, p] = await Promise.all([
            supabase.from("student_documents").select("*").eq("student_id", s.id),
            supabase.from("memberships").select("*, membership_plans(name)").eq("student_id", s.id),
            supabase.from("student_attendance").select("*, seats(seat_number)").eq("student_id", s.id).order("attendance_date", { ascending: false }).limit(8),
            supabase.from("book_circulations").select("*, book_copies(barcode, books(title))").eq("student_id", s.id).order("issued_at", { ascending: false }).limit(8),
            supabase.from("payments").select("*, payment_methods(name)").eq("student_id", s.id).order("paid_at", { ascending: false }).limit(8),
        ]);
        setProfile({ docs: d.data ?? [], mems: m.data ?? [], att: a.data ?? [], books: b.data ?? [], pays: p.data ?? [] });
    };
    const filtered = students.filter((s) => {
        const q = search.toLowerCase();
        const matchQ = (s.users?.full_name ?? "").toLowerCase().includes(q) || (s.enrollment_no ?? "").toLowerCase().includes(q) || (s.users?.phone ?? "").toLowerCase().includes(q);
        const matchB = batchFilter === "all" || s.batch_id === batchFilter;
        const matchS = statusFilter === "all" || s.status === statusFilter;
        return matchQ && matchB && matchS;
    });
    return (<div className="space-y-6">
      <PageHeader title="Branch Student Management" description="Register students (sent to Owner for approval), manage batches, documents & profiles" actions={<button onClick={openRegister} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            <Plus className="h-4 w-4"/> Register Student
          </button>}/>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-3">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-slate-400"/>
          <input placeholder="Search Name, ID, or Mobile..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none"/>
        </div>
        <select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
          <option value="all">All Batches</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading ? (<LoadingState />) : filtered.length === 0 ? (<EmptyState title="No students in this branch"/>) : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Batch & Exam</th>
                <th className="px-4 py-3">Membership</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => {
                const mem = (s.memberships ?? []).find((m) => m.status === "active");
                return (<tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.users?.full_name}</p>
                      <p className="text-slate-500">{s.enrollment_no} · {s.users?.phone}</p>
                    </td>
                    <td className="px-4 py-3">{s.batches?.name ?? "—"} · <span className="text-slate-500">{s.target_exam}</span></td>
                    <td className="px-4 py-3">{mem ? `${mem.membership_plans?.name} (${mem.end_date})` : "None"}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status}/></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button onClick={() => openProfile(s)} className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"><Eye className="h-3.5 w-3.5"/></button>
                        <button onClick={() => openEdit(s)} className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"><Edit2 className="h-3.5 w-3.5"/></button>
                      </div>
                    </td>
                  </tr>);
            })}
            </tbody>
          </table>
        </div>)}

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Student" : "Register New Student (Submits for Owner Approval)"}>
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Full Name *" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input required disabled={!!editing} placeholder="Enrollment ID *" value={form.enrollment_no} onChange={(e) => setForm({ ...form, enrollment_no: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"/>
            <input required type="email" disabled={!!editing} placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"/>
            <input required placeholder="Mobile *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Batch...</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input required placeholder="Exam Category" value={form.target_exam} onChange={(e) => setForm({ ...form, target_exam: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          {!editing && (<div className="grid grid-cols-2 gap-3">
              <select value={form.requested_plan_id} onChange={(e) => setForm({ ...form, requested_plan_id: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
                <option value="">Requested Plan...</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input placeholder="Document URL (Aadhaar/Photo)" value={form.doc_url} onChange={(e) => setForm({ ...form, doc_url: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            </div>)}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">{editing ? "Update" : "Submit for Approval"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!selectedStudent} onClose={() => setSelectedStudent(null)} title={selectedStudent?.users?.full_name ?? "Student Profile"} maxWidth="max-w-2xl">
        {!profile ? <LoadingState /> : (<div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
              <div>ID: <strong>{selectedStudent.enrollment_no}</strong></div>
              <div>Phone: <strong>{selectedStudent.users?.phone}</strong></div>
              <div>Exam: <strong>{selectedStudent.target_exam}</strong></div>
              <div>Status: <StatusBadge status={selectedStudent.status}/></div>
            </div>
            <div>
              <h4 className="mb-1 font-semibold uppercase text-slate-500">Memberships ({profile.mems.length})</h4>
              {profile.mems.map((m) => <p key={m.id}>{m.membership_plans?.name} · {m.start_date} → {m.end_date} ({m.status})</p>)}
            </div>
            <div>
              <h4 className="mb-1 font-semibold uppercase text-slate-500">Issued Books ({profile.books.length})</h4>
              {profile.books.map((b) => <p key={b.id}>{b.book_copies?.books?.title} · Due {b.due_date} ({b.status})</p>)}
            </div>
          </div>)}
      </Modal>
    </div>);
}
