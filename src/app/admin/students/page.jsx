"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Search, Eye, CheckCircle2, XCircle, Clock, GraduationCap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";
export default function StudentsPage() {
    const [tab, setTab] = useState("all");
    const [students, setStudents] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);
    const [branches, setBranches] = useState([]);
    const [batches, setBatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [branchFilter, setBranchFilter] = useState("all");
    const [batchFilter, setBatchFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [profileData, setProfileData] = useState(null);
    const [profileError, setProfileError] = useState("");
    const profileRequestId = useRef(0);
    const [rejectModal, setRejectModal] = useState(null);
    const [rejectReason, setRejectReason] = useState("");
    const [processingId, setProcessingId] = useState(null);
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const [stuRes, reqRes, brRes, batRes] = await Promise.all([
            supabase
                .from("students")
                .select("*, users(full_name, email, phone, avatar_url), branches(id, code, name), batches(id, name), memberships(id, status, end_date, membership_plans(name))")
                .is("deleted_at", null)
                .order("created_at", { ascending: false }),
            supabase
                .from("student_registration_requests")
                .select("*, branches(id, code, name), membership_plans(id, name, duration_days, price), students(*, users(id, full_name, email, phone, avatar_url))")
                .order("created_at", { ascending: false }),
            supabase.from("branches").select("id, code, name").is("deleted_at", null),
            supabase.from("batches").select("id, name, branch_id"),
        ]);
        setStudents(stuRes.data ?? []);
        setPendingRequests(reqRes.data ?? []);
        setBranches(brRes.data ?? []);
        setBatches(batRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const openProfile = async (s) => {
        const requestId = ++profileRequestId.current;
        setSelectedStudent(s);
        setProfileData(null);
        setProfileError("");
        const supabase = createClient();
        try {
            const results = await Promise.all([
                supabase.from("memberships").select("*, membership_plans(name)").eq("student_id", s.id).order("start_date", { ascending: false }),
                supabase.from("student_attendance").select("*, seats(seat_number)").eq("student_id", s.id).order("attendance_date", { ascending: false }).limit(10),
                supabase.from("book_circulations").select("*, book_copies(barcode, books(title))").eq("student_id", s.id).order("issued_at", { ascending: false }).limit(10),
                supabase.from("payments").select("*, payment_methods(name)").eq("student_id", s.id).order("paid_at", { ascending: false }).limit(10),
            ]);
            if (profileRequestId.current !== requestId)
                return;
            const failedResult = results.find((result) => result.error);
            if (failedResult?.error)
                throw failedResult.error;
            const [memRes, attRes, bkRes, payRes] = results;
            setProfileData({
                memberships: memRes.data ?? [],
                attendance: attRes.data ?? [],
                books: bkRes.data ?? [],
                payments: payRes.data ?? [],
            });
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
        setProfileData(null);
        setProfileError("");
    };
    const handleApprove = async (req) => {
        setProcessingId(req.id);
        const supabase = createClient();
        const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
        const { error: requestError } = await supabase
            .from("student_registration_requests")
            .update({ status: "approved", reviewed_by: ownerRow?.id, reviewed_at: new Date().toISOString() })
            .eq("id", req.id);
        if (requestError) {
            setProcessingId(null);
            return;
        }
        const { error: studentError } = await supabase.from("students").update({ status: "approved" }).eq("id", req.student_id);
        if (studentError) {
            setProcessingId(null);
            return;
        }
        // Create notification for student
        const { data: notif } = await supabase
            .from("notifications")
            .insert({
            branch_id: req.branch_id,
            title: "Registration Approved!",
            message: `Welcome to ${req.branches?.name}! Your student registration (${req.students?.enrollment_no}) has been approved by the Owner.`,
            notification_type: "system",
            target_role_code: "student",
            sender_id: ownerRow?.id,
        })
            .select()
            .single();
        if (notif && req.students?.users?.id) {
            await supabase.from("notification_recipients").insert({
                notification_id: notif.id,
                user_id: req.students.users.id,
            });
        }
        await logAudit({
            branchId: req.branch_id,
            action: "APPROVE",
            tableName: "student_registration_requests",
            recordId: req.id,
            newValues: { student_id: req.student_id, status: "approved" },
        });
        setProcessingId(null);
        loadData();
    };
    const handleReject = async (e) => {
        e.preventDefault();
        if (!rejectModal)
            return;
        setProcessingId(rejectModal.id);
        const supabase = createClient();
        const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
        const { error: requestError } = await supabase
            .from("student_registration_requests")
            .update({
            status: "rejected",
            reviewed_by: ownerRow?.id,
            reviewed_at: new Date().toISOString(),
            rejection_reason: rejectReason,
        })
            .eq("id", rejectModal.id);
        if (requestError) {
            setProcessingId(null);
            return;
        }
        const { error: studentError } = await supabase.from("students").update({ status: "rejected" }).eq("id", rejectModal.student_id);
        if (studentError) {
            setProcessingId(null);
            return;
        }
        const { data: notif } = await supabase
            .from("notifications")
            .insert({
            branch_id: rejectModal.branch_id,
            title: "Registration Rejected",
            message: `Your registration request was declined. Reason: ${rejectReason || "Contact branch staff."}`,
            notification_type: "system",
            target_role_code: "student",
            sender_id: ownerRow?.id,
        })
            .select()
            .single();
        if (notif && rejectModal.students?.users?.id) {
            await supabase.from("notification_recipients").insert({
                notification_id: notif.id,
                user_id: rejectModal.students.users.id,
            });
        }
        await logAudit({
            branchId: rejectModal.branch_id,
            action: "REJECT",
            tableName: "student_registration_requests",
            recordId: rejectModal.id,
            newValues: { reason: rejectReason },
        });
        setProcessingId(null);
        setRejectModal(null);
        setRejectReason("");
        loadData();
    };
    const pendingOnly = pendingRequests.filter((r) => r.status === "pending");
    const filteredStudents = students.filter((s) => {
        const q = search.toLowerCase();
        const matchesSearch = (s.users?.full_name ?? "").toLowerCase().includes(q) ||
            (s.enrollment_no ?? "").toLowerCase().includes(q) ||
            (s.users?.phone ?? "").toLowerCase().includes(q);
        const matchesBranch = branchFilter === "all" || s.branch_id === branchFilter;
        const matchesBatch = batchFilter === "all" || s.batch_id === batchFilter;
        const matchesStatus = statusFilter === "all" || s.status === statusFilter;
        return matchesSearch && matchesBranch && matchesBatch && matchesStatus;
    });
    return (<div className="space-y-6">
      <PageHeader title="Student Management" description="View students across all branches and approve or reject registration requests" actions={<div className="flex rounded-lg border border-slate-200 bg-white p-1">
            <button onClick={() => setTab("all")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "all" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
              All Students ({students.length})
            </button>
            <button onClick={() => setTab("pending")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "pending" ? "bg-amber-500 text-white" : "text-slate-600"}`}>
              <Clock className="h-3.5 w-3.5"/>
              Pending Approvals ({pendingOnly.length})
            </button>
          </div>}/>

      {tab === "pending" ? (loading ? (<LoadingState />) : pendingOnly.length === 0 ? (<EmptyState title="No pending registration requests" description="New student and librarian-submitted registrations appear here."/>) : (<div className="space-y-3">
            {pendingOnly.map((req) => (<div key={req.id} className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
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
                      ID: {req.students?.enrollment_no} · Age: {req.students?.age ?? "—"} · Phone: {req.students?.users?.phone} · Branch: {req.branches?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Requested Plan: <strong>{req.membership_plans?.name ?? "Standard"}</strong> · Exam: {req.students?.target_exam}
                    </p>
                    {req.rejection_reason && (<p className="mt-1 text-xs text-rose-600">Rejection reason: {req.rejection_reason}</p>)}
                  </div>
                </div>

                {req.status === "pending" && (<div className="flex items-center gap-2">
                    <button onClick={() => handleApprove(req)} disabled={processingId === req.id} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                      <CheckCircle2 className="h-4 w-4"/> Approve
                    </button>
                    <button onClick={() => setRejectModal(req)} disabled={processingId === req.id} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                      <XCircle className="h-4 w-4"/> Reject
                    </button>
                  </div>)}
              </div>))}
          </div>)) : (<>
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-4">
            <div className="flex items-center gap-2 sm:col-span-1">
              <Search className="h-4 w-4 text-slate-400"/>
              <input type="text" placeholder="Name, ID, or Mobile..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none"/>
            </div>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
              <option value="all">All Branches</option>
              {branches.map((b) => (<option key={b.id} value={b.id}>{b.code} — {b.name}</option>))}
            </select>
            <select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
              <option value="all">All Batches</option>
              {batches.map((bt) => (<option key={bt.id} value={bt.id}>{bt.name}</option>))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
              <option value="all">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {loading ? (<LoadingState />) : filteredStudents.length === 0 ? (<EmptyState title="No students match your filters"/>) : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Branch & Batch</th>
                    <th className="px-4 py-3">Exam Target</th>
                    <th className="px-4 py-3">Membership</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((s) => {
                    const activeMem = (s.memberships ?? []).find((m) => m.status === "active");
                    return (<tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {s.users?.avatar_url ? <img src={s.users.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover"/> : <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E8EA] text-[10px] font-semibold text-[#01475E]">{s.users?.full_name?.slice(0, 1)}</div>}
                            <div>
                              <p className="font-semibold text-slate-900">{s.users?.full_name}</p>
                              <p className="text-xs text-slate-500">{s.enrollment_no} · Age {s.age ?? "—"} · {s.users?.phone}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-slate-800">{s.branches?.code}</p>
                          <p className="text-slate-500">{s.batches?.name ?? "No Batch"}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">{s.target_exam}</td>
                        <td className="px-4 py-3 text-xs">
                          {activeMem ? (<div>
                              <span className="font-medium text-emerald-700">{activeMem.membership_plans?.name}</span>
                              <p className="text-[11px] text-slate-500">Valid till {activeMem.end_date}</p>
                            </div>) : (<span className="text-slate-400">No active plan</span>)}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={s.status}/></td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => openProfile(s)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                            <Eye className="h-3.5 w-3.5"/> View
                          </button>
                        </td>
                      </tr>);
                })}
                </tbody>
              </table>
            </div>)}
        </>)}

      {/* Reject Reason Modal */}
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

      {/* Student Full Profile Modal */}
      <Modal open={!!selectedStudent} onClose={closeProfile} title={selectedStudent?.users?.full_name ?? "Student Profile"} maxWidth="max-w-3xl">
        {profileError ? <div role="alert" className="space-y-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>Could not load this student&apos;s profile: {profileError}</p>
          <button type="button" onClick={() => openProfile(selectedStudent)} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold">Try again</button>
        </div> : !selectedStudent || !profileData ? (<LoadingState />) : (<div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
              <div><span className="text-slate-500">Enrollment ID:</span> <strong className="block">{selectedStudent.enrollment_no}</strong></div>
              <div><span className="text-slate-500">Age:</span> <strong className="block">{selectedStudent.age ?? "—"}</strong></div>
              <div><span className="text-slate-500">Phone:</span> <strong className="block">{selectedStudent.users?.phone}</strong></div>
              <div><span className="text-slate-500">Email:</span> <strong className="block">{selectedStudent.users?.email}</strong></div>
              <div><span className="text-slate-500">Branch:</span> <strong className="block">{selectedStudent.branches?.name}</strong></div>
              <div><span className="text-slate-500">Batch:</span> <strong className="block">{selectedStudent.batches?.name ?? "—"}</strong></div>
              <div><span className="text-slate-500">Exam Category:</span> <strong className="block">{selectedStudent.target_exam}</strong></div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 font-semibold uppercase text-slate-500">Memberships</h4>
                <div className="space-y-1.5">
                  {profileData.memberships.length === 0 ? <p className="text-slate-400">None</p> : profileData.memberships.map((m) => (<div key={m.id} className="flex justify-between rounded border border-slate-200 p-2">
                      <div>
                        <p className="font-semibold">{m.membership_plans?.name}</p>
                        <p className="text-slate-500">{m.start_date} → {m.end_date}</p>
                      </div>
                      <StatusBadge status={m.status}/>
                    </div>))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase text-slate-500">Issued Books</h4>
                <div className="space-y-1.5">
                  {profileData.books.length === 0 ? <p className="text-slate-400">None</p> : profileData.books.map((b) => (<div key={b.id} className="flex justify-between rounded border border-slate-200 p-2">
                      <div>
                        <p className="font-semibold">{b.book_copies?.books?.title}</p>
                        <p className="text-slate-500">Due: {b.due_date}</p>
                      </div>
                      <StatusBadge status={b.status}/>
                    </div>))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase text-slate-500">Recent Attendance</h4>
                <div className="space-y-1.5">
                  {profileData.attendance.length === 0 ? <p className="text-slate-400">None</p> : profileData.attendance.map((a) => (<div key={a.id} className="flex justify-between rounded border border-slate-200 p-2">
                      <span>{a.attendance_date} {a.seats?.seat_number ? `(Seat ${a.seats.seat_number})` : ""}</span>
                      <StatusBadge status={a.status}/>
                    </div>))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase text-slate-500">Payment History</h4>
                <div className="space-y-1.5">
                  {profileData.payments.length === 0 ? <p className="text-slate-400">None</p> : profileData.payments.map((p) => (<div key={p.id} className="flex justify-between rounded border border-slate-200 p-2">
                      <span>{p.payment_for} ({p.payment_methods?.name})</span>
                      <strong>₹{Number(p.amount).toLocaleString("en-IN")}</strong>
                    </div>))}
                </div>
              </div>
            </div>
          </div>)}
      </Modal>
    </div>);
}
