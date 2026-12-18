"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Search, Eye, Edit2, ImagePlus, CheckCircle2, XCircle, Clock, GraduationCap, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState, PillSelect, StyledDropdown } from "@/components/ui";

const getStudentSaveError = (error) => {
    const message = error?.message ?? "Could not save student.";
    if (/could not find the ['"]?age['"]? column of ['"]?students['"]? in the schema cache/i.test(message)) {
        return "Student age support is not active in Supabase yet. Apply database/014_student_age_profile_photos.sql in the Supabase SQL Editor to add the column and reload the schema cache.";
    }
    if (/register_student_by_staff/i.test(message) && /schema cache|could not find|does not exist/i.test(message)) {
        return "Atomic student registration is not installed yet. Apply database/016_atomic_staff_student_registration.sql in Supabase, then refresh the page.";
    }
    if (/users_email_key/i.test(message)) {
        return "This email is already registered. Search existing student records or use the existing online registration request.";
    }
    if (/users_phone_key/i.test(message)) {
        return "This mobile number is already registered. Check the existing student record or enter a different number.";
    }
    if (/students_enrollment_no_key/i.test(message)) {
        return "This enrollment ID is already in use. Generate a different enrollment ID.";
    }
    return message;
};

export default function StaffStudentsPage() {
    const { branchId } = useStaffContext();
    const [tab, setTab] = useState("all");
    const [students, setStudents] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);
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
    const [profileError, setProfileError] = useState("");
    const [registrationNotice, setRegistrationNotice] = useState("");
    const [registrationError, setRegistrationError] = useState("");
    const [actionError, setActionError] = useState("");
    const [rejectModal, setRejectModal] = useState(null);
    const [rejectReason, setRejectReason] = useState("");
    const [processingId, setProcessingId] = useState(null);
    const profileRequestId = useRef(0);
    const [formError, setFormError] = useState("");
    const [profilePhoto, setProfilePhoto] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: "",
        age: "",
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
    useEffect(() => {
        if (!profilePhoto)
            return;
        const previewUrl = URL.createObjectURL(profilePhoto);
        setPhotoPreview(previewUrl);
        return () => URL.revokeObjectURL(previewUrl);
    }, [profilePhoto]);
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [stRes, reqRes, btRes, plRes] = await Promise.all([
            supabase
                .from("students")
                .select("*, users(id, full_name, email, phone, avatar_url, auth_user_id), branches(id, code, name), batches(id, name), memberships(status, end_date, membership_plans(name))")
                .eq("branch_id", branchId)
                .is("deleted_at", null)
                .order("created_at", { ascending: false }),
            supabase
                .from("student_registration_requests")
                .select("*, branches(id, code, name), membership_plans(id, name, duration_days, price), students(*, users(id, full_name, email, phone, avatar_url))")
                .eq("branch_id", branchId)
                .eq("status", "pending")
                .order("created_at", { ascending: false }),
            supabase.from("batches").select("*").eq("branch_id", branchId).eq("is_active", true),
            supabase.from("membership_plans").select("*").eq("is_active", true).is("deleted_at", null),
        ]);
        setStudents(stRes.data ?? []);
        setPendingRequests(reqRes.data ?? []);
        setBatches(btRes.data ?? []);
        setPlans(plRes.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const openRegister = () => {
        setRegistrationNotice("");
        setRegistrationError("");
        setEditing(null);
        setForm({
            full_name: "",
            email: "",
            phone: "",
            age: "",
            enrollment_no: `SAH-${crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,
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
        setFormError("");
        setProfilePhoto(null);
        setPhotoPreview("");
        setShowForm(true);
    };
    const openEdit = (s) => {
        setEditing(s);
        setForm({
            full_name: s.users?.full_name ?? "",
            email: s.users?.email ?? "",
            phone: s.users?.phone ?? "",
            age: s.age ?? "",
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
        setFormError("");
        setProfilePhoto(null);
        setPhotoPreview(s.users?.avatar_url ?? "");
        setShowForm(true);
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        const supabase = createClient();
        const age = form.age === "" ? null : Number(form.age);
        if (!editing && (!Number.isInteger(age) || age < 3 || age > 120)) {
            setFormError("Enter an age between 3 and 120.");
            return;
        }
        if (form.age !== "" && (!Number.isInteger(age) || age < 3 || age > 120)) {
            setFormError("Enter an age between 3 and 120.");
            return;
        }
        if (!editing || age !== null) {
            const { error: ageSchemaError } = await supabase.from("students").select("age").limit(0);
            if (ageSchemaError && /could not find the ['"]?age['"]? column of ['"]?students['"]? in the schema cache/i.test(ageSchemaError.message)) {
                setFormError(getStudentSaveError(ageSchemaError));
                return;
            }
        }
        let avatarPath = null;
        let avatarUrl = editing?.users?.avatar_url ?? "";
        if (profilePhoto) {
            const extensionByType = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
            const extension = extensionByType[profilePhoto.type];
            if (!extension || profilePhoto.size > 2 * 1024 * 1024) {
                setFormError("Choose a JPG, PNG, or WebP photo under 2 MB.");
                return;
            }
            avatarPath = `${branchId}/${crypto.randomUUID()}.${extension}`;
            const { error: uploadError } = await supabase.storage
                .from("student-avatars")
                .upload(avatarPath, profilePhoto, { contentType: profilePhoto.type, cacheControl: "3600", upsert: false });
            if (uploadError) {
                setFormError(`Profile photo upload failed: ${uploadError.message}`);
                return;
            }
            avatarUrl = supabase.storage.from("student-avatars").getPublicUrl(avatarPath).data.publicUrl;
        }
        if (editing) {
            const userUpdates = { full_name: form.full_name, phone: form.phone };
            if (profilePhoto)
                userUpdates.avatar_url = avatarUrl;
            const { error: uErr } = await supabase.from("users").update(userUpdates).eq("id", editing.user_id);
            if (uErr) {
                if (avatarPath)
                    await supabase.storage.from("student-avatars").remove([avatarPath]);
                setFormError(uErr.message);
                return;
            }
            const { error: sErr } = await supabase
                .from("students")
                .update({
                batch_id: form.batch_id || null,
                ...(age !== null ? { age } : {}),
                target_exam: form.target_exam,
                gender: form.gender,
                address: form.address,
                guardian_name: form.guardian_name,
                guardian_phone: form.guardian_phone,
            })
                .eq("id", editing.id);
            if (sErr) { setFormError(getStudentSaveError(sErr)); return; }
            await logAudit({ branchId, action: "UPDATE", tableName: "students", recordId: editing.id });
        }
        else {
            const { data: registrationResult, error: registrationError } = await supabase.rpc("register_student_by_staff", {
                p_branch_id: branchId,
                p_full_name: form.full_name.trim(),
                p_email: form.email.trim().toLowerCase(),
                p_phone: form.phone.trim(),
                p_age: age,
                p_enrollment_no: form.enrollment_no.trim().toUpperCase(),
                p_batch_id: form.batch_id || null,
                p_target_exam: form.target_exam.trim(),
                p_gender: form.gender,
                p_address: form.address.trim() || null,
                p_guardian_name: form.guardian_name.trim() || null,
                p_guardian_phone: form.guardian_phone.trim() || null,
                p_requested_plan_id: form.requested_plan_id || null,
                p_doc_type: form.doc_type,
                p_doc_url: form.doc_url.trim() || null,
                p_avatar_url: avatarUrl || null,
            });
            if (registrationError) {
                if (avatarPath)
                    await supabase.storage.from("student-avatars").remove([avatarPath]);
                setFormError(getStudentSaveError(registrationError));
                return;
            }
            if (avatarPath && registrationResult?.already_exists) {
                await supabase.storage.from("student-avatars").remove([avatarPath]);
            }
            if (!registrationResult?.already_exists) {
                await logAudit({
                    branchId,
                    action: "INSERT",
                    tableName: "students",
                    recordId: registrationResult?.student_id ?? null,
                });
                try {
                    const response = await fetch("/api/staff/students/password-setup", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ studentId: registrationResult.student_id }),
                    });
                    const result = await response.json();
                    if (!response.ok) {
                        setRegistrationError(`Student registered and approved, but the login setup email could not be sent: ${result.error ?? "Please try again later."}`);
                    } else {
                        setRegistrationNotice("Student registered and activated immediately.");
                    }
                } catch {
                    setRegistrationError("Student registered and approved, but the login setup email could not be sent. Please try again later.");
                }
            } else {
                setRegistrationNotice("This student's pending branch registration has been approved and activated immediately.");
            }
        }
        setShowForm(false);
        await loadData();
    };
    const openProfile = async (s) => {
        const requestId = ++profileRequestId.current;
        setSelectedStudent(s);
        setProfile(null);
        setProfileError("");
        const supabase = createClient();
        try {
            const results = await Promise.all([
                supabase.from("student_documents").select("*").eq("student_id", s.id),
                supabase.from("memberships").select("*, membership_plans(name)").eq("student_id", s.id),
                supabase.from("student_attendance").select("*, seats(seat_number)").eq("student_id", s.id).order("attendance_date", { ascending: false }).limit(8),
                supabase.from("book_circulations").select("*, book_copies(barcode, books(title))").eq("student_id", s.id).order("issued_at", { ascending: false }).limit(8),
                supabase.from("payments").select("*, payment_methods(name)").eq("student_id", s.id).order("paid_at", { ascending: false }).limit(8),
            ]);
            if (profileRequestId.current !== requestId)
                return;
            const failedResult = results.find((result) => result.error);
            if (failedResult?.error)
                throw failedResult.error;
            const [d, m, a, b, p] = results;
            setProfile({ docs: d.data ?? [], mems: m.data ?? [], att: a.data ?? [], books: b.data ?? [], pays: p.data ?? [] });
        }
        catch (error) {
            if (profileRequestId.current !== requestId)
                return;
            setProfileError(error?.message ?? "Could not load this student profile.");
        }
    };
    const closeProfile = () => {
        profileRequestId.current += 1;
        setSelectedStudent(null);
        setProfile(null);
        setProfileError("");
    };
    const submitReview = async (request, status, reason = "") => {
        setProcessingId(request.id);
        setActionError("");
        setRegistrationNotice("");
        try {
            const response = await fetch("/api/staff/student-registrations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ requestId: request.id, status, rejectionReason: reason }),
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error ?? "Unable to update this registration.");
            }
            if (status === "rejected") {
                setRejectModal(null);
                setRejectReason("");
            }
            setRegistrationNotice(result.message ?? `Student registration ${status}.`);
            await loadData();
        } catch (error) {
            setActionError(error.message ?? "Unable to update this registration.");
        } finally {
            setProcessingId(null);
        }
    };
    const sendLoginLink = async (student) => {
        setProcessingId(student.id);
        setActionError("");
        setRegistrationNotice("");
        try {
            const response = await fetch("/api/staff/student-registrations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "invite", studentId: student.id }),
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error ?? "Unable to send the login email.");
            }
            setRegistrationNotice(result.message ?? "Password setup email sent.");
        } catch (error) {
            setActionError(error.message ?? "Unable to send the login email.");
        } finally {
            setProcessingId(null);
        }
    };
    const handleApprove = (req) => submitReview(req, "approved");
    const handleReject = async (e) => {
        e.preventDefault();
        if (!rejectModal)
            return;
        await submitReview(rejectModal, "rejected", rejectReason);
    };
    const filtered = students.filter((s) => {
        const q = search.toLowerCase();
        const matchQ = (s.users?.full_name ?? "").toLowerCase().includes(q) || (s.enrollment_no ?? "").toLowerCase().includes(q) || (s.users?.phone ?? "").toLowerCase().includes(q);
        const matchB = batchFilter === "all" || s.batch_id === batchFilter;
        const matchS = statusFilter === "all" || s.status === statusFilter;
        return matchQ && matchB && matchS;
    });
    return (<div className="space-y-6">
      <PageHeader title="Branch Student Management" description="Register active students immediately, review branch signup requests, and manage profiles" actions={<div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-1">
              <button onClick={() => setTab("all")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "all" ? "bg-[#005F5B] text-white" : "text-slate-600"}`}>
                All Students ({students.length})
              </button>
              <button onClick={() => setTab("pending")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "pending" ? "bg-amber-500 text-white" : "text-slate-600"}`}>
                <Clock className="h-3.5 w-3.5"/>
                Pending Approvals ({pendingRequests.length})
              </button>
            </div>
            <button onClick={openRegister} className="inline-flex items-center gap-2 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              <Plus className="h-4 w-4"/> Register Student
            </button>
          </div>}/>
      {actionError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{actionError}</p>}
      {registrationNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{registrationNotice}</p>}
      {registrationError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{registrationError}</p>}

      {tab === "pending" ? (loading ? (<LoadingState />) : pendingRequests.length === 0 ? (<EmptyState title="No pending registration requests" description="New student self-registrations for your branch appear here for review."/>) : (<div className="space-y-3">
          {pendingRequests.map((req) => (<div key={req.id} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                {req.students?.users?.avatar_url ? <img src={req.students.users.avatar_url} alt="" className="h-11 w-11 rounded-full object-cover"/> : <div className="rounded-lg bg-amber-50 p-2.5 text-amber-700">
                  <GraduationCap className="h-5 w-5"/>
                </div>}
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{req.students?.users?.full_name}</h3>
                    <StatusBadge status={req.status}/>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    ID: {req.students?.enrollment_no} · Phone: {req.students?.users?.phone} · Email: {req.students?.users?.email}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Branch: {req.branches?.name} · Requested Plan: <strong>{req.membership_plans?.name ?? "Standard"}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => handleApprove(req)} disabled={processingId === req.id} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4"/> Approve
                </button>
                <button onClick={() => setRejectModal(req)} disabled={processingId === req.id} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                  <XCircle className="h-4 w-4"/> Reject
                </button>
              </div>
            </div>))}
        </div>)) : (<>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <PillSelect value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
              <option value="all">All Batches</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </PillSelect>
          </div>
          <div className="w-full sm:w-[180px] lg:justify-end">
            <StyledDropdown
              label="Filter students by status"
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-full"
              options={[
                { value: "all", label: "All Statuses" },
                { value: "pending", label: "Pending" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
              ]}
            />
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FBFB] px-3 py-2.5 focus-within:border-[#005F5B] focus-within:ring-2 focus-within:ring-[#005F5B]/10">
          <Search className="h-4 w-4 shrink-0 text-slate-400"/>
          <input placeholder="Search Name, ID, or Mobile..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full bg-transparent text-sm focus:outline-none"/>
        </div>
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
                      <div className="flex items-center gap-2">
                        {s.users?.avatar_url ? <img src={s.users.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover"/> : <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F4F2] text-[10px] font-semibold text-[#005F5B]">{s.users?.full_name?.slice(0, 1)}</div>}
                        <div>
                          <p className="font-semibold text-slate-900">{s.users?.full_name}</p>
                          <p className="text-slate-500">{s.enrollment_no} · Age {s.age ?? "—"} · {s.users?.phone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{s.batches?.name ?? "—"} · <span className="text-slate-500">{s.target_exam}</span></td>
                    <td className="px-4 py-3">{mem ? `${mem.membership_plans?.name} (${mem.end_date})` : "None"}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status}/></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {s.status === "approved" && <button onClick={() => sendLoginLink(s)} disabled={processingId === s.id} title={s.users?.auth_user_id ? "Resend login link" : "Send login link"} className="rounded border border-slate-200 p-1.5 text-[#01526D] hover:bg-slate-100 disabled:opacity-50"><Mail className="h-3.5 w-3.5"/></button>}
                        <button onClick={() => openProfile(s)} className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"><Eye className="h-3.5 w-3.5"/></button>
                        <button onClick={() => openEdit(s)} className="rounded border border-slate-200 p-1.5 hover:bg-slate-100"><Edit2 className="h-3.5 w-3.5"/></button>
                      </div>
                    </td>
                  </tr>);
            })}
            </tbody>
          </table>
        </div>)}
      </>)}

      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Reject Registration Request" maxWidth="max-w-md">
        <form onSubmit={handleReject} className="space-y-3">
          <p className="text-xs text-slate-600">
            Provide a reason for rejecting <strong>{rejectModal?.students?.users?.full_name}</strong>:
          </p>
          <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Incomplete ID proof document..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectModal(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Confirm Reject</button>
          </div>
        </form>
      </Modal>
      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Student" : "Register New Student"} maxWidth="max-w-3xl">
        <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1 text-sm">
          {formError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-[#005F5B]">
              {photoPreview ? <img src={photoPreview} alt="Student profile preview" className="h-20 w-20 rounded-full object-cover"/> : <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E6F4F2] text-[#005F5B]"><ImagePlus className="h-7 w-7"/></div>}
              <span className="text-xs font-semibold text-slate-700">{photoPreview ? "Change profile photo" : "Add profile photo"}</span>
              <span className="text-[11px] text-slate-500">JPG, PNG, or WebP · up to 2 MB</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024)) {
                    setFormError("Choose a JPG, PNG, or WebP photo under 2 MB.");
                    e.target.value = "";
                    setProfilePhoto(null);
                    setPhotoPreview(editing?.users?.avatar_url ?? "");
                    return;
                }
                setFormError("");
                setProfilePhoto(file);
              }}/>
            </label>
            <div className="min-w-0">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium text-slate-600">Full name *
                <input required placeholder="Student's full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Age *
                <input required={!editing} type="number" min="3" max="120" placeholder="Age in years" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Email *
                <input required type="email" disabled={!!editing} placeholder="name@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Mobile number *
                <input required type="tel" placeholder="Mobile number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Enrollment ID *
                <input required disabled={!!editing} placeholder="Enrollment ID" value={form.enrollment_no} onChange={(e) => setForm({ ...form, enrollment_no: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"/>
              </label>
              <div className="space-y-1 text-xs font-medium text-slate-600">
                <p>Gender</p>
                <StyledDropdown
                  label="Gender"
                  value={form.gender}
                  onChange={(value) => setForm({ ...form, gender: value })}
                  className="w-full"
                  options={[
                    { value: "male", label: "Male" },
                    { value: "female", label: "Female" },
                    { value: "other", label: "Other" },
                  ]}
                />
              </div>
              <div className="space-y-1 text-xs font-medium text-slate-600">
                <p>Batch</p>
                <StyledDropdown
                  label="Batch"
                  value={form.batch_id}
                  onChange={(value) => setForm({ ...form, batch_id: value })}
                  className="w-full"
                  options={[
                    { value: "", label: "Select batch (optional)" },
                    ...batches.map((batch) => ({ value: batch.id, label: batch.name })),
                  ]}
                />
              </div>
              <label className="space-y-1 text-xs font-medium text-slate-600">Exam category
                <input required placeholder="Exam category" value={form.target_exam} onChange={(e) => setForm({ ...form, target_exam: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Guardian name
                <input placeholder="Parent or guardian" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600">Guardian mobile
                <input type="tel" placeholder="Guardian's mobile number" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-600 sm:col-span-2">Address
                <textarea rows={2} placeholder="Full address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </label>
              </div>
              {!editing && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-medium text-slate-600 sm:col-span-2">Requested membership plan (optional)
                  <StyledDropdown
                    label="Requested membership plan"
                    value={form.requested_plan_id}
                    onChange={(value) => setForm({ ...form, requested_plan_id: value })}
                    className="w-full"
                    options={[
                      { value: "", label: "Select membership plan (optional)" },
                      ...plans.map((plan) => ({ value: plan.id, label: plan.name })),
                    ]}
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-600">Document type
                  <StyledDropdown
                    label="Document type"
                    value={form.doc_type}
                    onChange={(value) => setForm({ ...form, doc_type: value })}
                    className="w-full"
                    options={[
                      { value: "aadhaar", label: "Aadhaar" },
                      { value: "id_card", label: "ID card" },
                      { value: "marksheet", label: "Marksheet" },
                      { value: "other", label: "Other" },
                    ]}
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-600">Document URL (optional)
                  <input type="url" placeholder="Document URL" value={form.doc_url} onChange={(e) => setForm({ ...form, doc_url: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                </label>
              </div>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white">{editing ? "Update" : "Register Student"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!selectedStudent} onClose={closeProfile} title={selectedStudent?.users?.full_name ?? "Student Profile"} maxWidth="max-w-2xl">
        {profileError ? <div role="alert" className="space-y-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>Could not load this student&apos;s profile: {profileError}</p>
          <button type="button" onClick={() => openProfile(selectedStudent)} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold">Try again</button>
        </div> : !profile ? <LoadingState /> : (<div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
              <div>ID: <strong>{selectedStudent.enrollment_no}</strong></div>
              <div>Age: <strong>{selectedStudent.age ?? "—"}</strong></div>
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
