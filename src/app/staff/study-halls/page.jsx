"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState, PillSelect } from "@/components/ui";
import SeatFloorMap from "@/components/SeatFloorMap";
import SeatMapFilters from "@/components/SeatMapFilters";
export default function StaffStudyHallsPage() {
    const { branchId, ctx } = useStaffContext();
    const [halls, setHalls] = useState([]);
    const [seats, setSeats] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [requests, setRequests] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedSeat, setSelectedSeat] = useState(null);
    const [showAlloc, setShowAlloc] = useState(false);
    const [activeTab, setActiveTab] = useState("matrix");
    const [hallFilter, setHallFilter] = useState("all");
    const [errorMsg, setErrorMsg] = useState("");
    const [allocForm, setAllocForm] = useState({
        seat_id: "",
        student_id: "",
        allocation_type: "monthly_allocation",
        start_date: new Date().toISOString().slice(0, 10),
        end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const [hl, st, al, rq, stu] = await Promise.all([
            supabase.from("study_halls").select("*, branches(code, name), floors(floor_number, name)").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("seats").select("*, branches(code, name), study_halls(name, floors(floor_number, name))").eq("branch_id", branchId).is("deleted_at", null).order("seat_number"),
            supabase.from("seat_allocations").select("*, students(enrollment_no, users(full_name), memberships(end_date, status))").eq("branch_id", branchId).in("status", ["booked", "active"]).gte("end_date", today),
            supabase.from("seat_change_requests").select("*, students(enrollment_no, users(full_name)), seats!seat_change_requests_requested_seat_id_fkey(seat_number)").eq("branch_id", branchId).eq("status", "pending"),
            supabase.from("students").select("id, enrollment_no, users(full_name), memberships(status, end_date)").eq("branch_id", branchId).eq("status", "approved").is("deleted_at", null),
        ]);
        setHalls(hl.data ?? []);
        setSeats(st.data ?? []);
        setAllocations(al.data ?? []);
        setRequests(rq.data ?? []);
        setStudents(stu.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const getVisualState = (seat) => {
        if (seat.current_status === "maintenance")
            return "maintenance";
        if (seat.current_status === "occupied")
            return "occupied";
        if (seat.current_status === "reserved" || allocations.some((a) => a.seat_id === seat.id))
            return "booked";
        return "available";
    };
    const allocateSeat = async (e) => {
        e.preventDefault();
        setErrorMsg("");
        const stu = students.find((s) => s.id === allocForm.student_id);
        const hasMem = (stu?.memberships ?? []).some((m) => m.status === "active" && m.end_date >= new Date().toISOString().slice(0, 10));
        if (!hasMem) {
            setErrorMsg("Only students with an active membership can be allocated a seat.");
            return;
        }
        const supabase = createClient();
        const { error } = await supabase.from("seat_allocations").insert({
            branch_id: branchId,
            seat_id: allocForm.seat_id,
            student_id: allocForm.student_id,
            allocation_type: allocForm.allocation_type,
            start_date: allocForm.start_date,
            end_date: allocForm.end_date,
            status: "active",
        });
        if (error) {
            setErrorMsg(error.message.includes("exclude") ? "Double-booking prevented: Seat is already booked for overlapping dates." : error.message);
            return;
        }
        await supabase.from("seats").update({ current_status: "reserved" }).eq("id", allocForm.seat_id);
        await logAudit({ branchId, action: "INSERT", tableName: "seat_allocations", newValues: allocForm });
        await triggerNotificationEvent({
            eventType: "seat_booked",
            title: "Study hall seat allocated",
            message: `Your seat allocation (${allocForm.start_date} to ${allocForm.end_date}) is now active.`,
            branchId,
            studentId: allocForm.student_id,
            targetRoleCode: "student",
        });
        setShowAlloc(false);
        loadData();
    };
    const handleSeatChange = async (req, approve) => {
        const supabase = createClient();
        await supabase
            .from("seat_change_requests")
            .update({ status: approve ? "approved" : "rejected", reviewed_by: ctx?.userId, reviewed_at: new Date().toISOString() })
            .eq("id", req.id);
        if (approve) {
            await supabase.from("seat_allocations").update({ seat_id: req.requested_seat_id }).eq("id", req.current_allocation_id);
        }
        await triggerNotificationEvent({
            eventType: approve ? "seat_change_approved" : "seat_change_rejected",
            title: approve ? "Seat change request approved" : "Seat change request declined",
            message: approve
                ? `Your request to move to Seat ${req.seats?.seat_number ?? ""} has been approved.`
                : `Your request for Seat ${req.seats?.seat_number ?? ""} was declined by branch staff.`,
            branchId,
            studentId: req.student_id,
            targetRoleCode: "student",
        });
        loadData();
    };
    const filteredHalls = halls.filter((hall) => hallFilter === "all" || hall.id === hallFilter);
    const activeBranch = ctx?.branches?.find((branch) => branch.id === branchId);
    const selectedAlloc = selectedSeat ? allocations.find((a) => a.seat_id === selectedSeat.id) : null;
    return (<div className="space-y-6">
      <PageHeader title="Study Halls & Seats" actions={activeTab === "matrix" && <button onClick={() => { setErrorMsg(""); setShowAlloc(true); }} className="inline-flex items-center gap-2 rounded-lg bg-[#01526D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#013F55]">
            <Plus className="h-4 w-4"/> Allocate Seat
          </button>}/>

      <div role="tablist" aria-label="Study hall and seat management sections" className="flex w-full max-w-[360px] gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        <button type="button" role="tab" aria-selected={activeTab === "matrix"} onClick={() => setActiveTab("matrix")} className={`inline-flex h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "matrix" ? "bg-[#E0F2FE] text-[#01526D]" : "text-slate-600 hover:bg-slate-50"}`}>Seat Matrix</button>
        <button type="button" role="tab" aria-selected={activeTab === "requests"} onClick={() => setActiveTab("requests")} className={`inline-flex h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "requests" ? "bg-[#E0F2FE] text-[#01526D]" : "text-slate-600 hover:bg-slate-50"}`}>Seat Change Requests{requests.length > 0 ? ` (${requests.length})` : ""}</button>
      </div>

      {activeTab === "requests" && (loading ? <LoadingState /> : requests.length > 0 ? (<div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase text-amber-900">Pending Seat Change Requests ({requests.length})</h3>
          {requests.map((r) => (<div key={r.id} className="flex items-center justify-between rounded-lg bg-white p-3 text-xs">
              <span><strong>{r.students?.users?.full_name}</strong> requests Seat <strong>{r.seats?.seat_number}</strong> — {r.reason}</span>
              <div className="flex gap-2">
                <button onClick={() => handleSeatChange(r, true)} className="inline-flex items-center gap-1 rounded bg-[#01526D] px-2.5 py-1 text-white"><CheckCircle2 className="h-3.5 w-3.5"/> Approve</button>
                <button onClick={() => handleSeatChange(r, false)} className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-white"><XCircle className="h-3.5 w-3.5"/> Reject</button>
              </div>
            </div>))}
        </div>) : <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">There are no pending seat change requests.</div>)}

      {activeTab === "matrix" && <>
        <SeatMapFilters
          branchLabel={activeBranch ? `${activeBranch.code} — ${activeBranch.name}` : "Current Branch"}
          halls={halls}
          hallFilter={hallFilter}
          onHallChange={(event) => {
            setHallFilter(event.target.value);
            setSelectedSeat(null);
          }}
          onRefresh={loadData}
        />
        {loading ? (
          <LoadingState />
        ) : (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
            <div className="min-w-0">
              <SeatFloorMap
                halls={filteredHalls}
                seats={seats}
                getVisualState={getVisualState}
                selectedSeatId={selectedSeat?.id}
                onSeatSelect={(seat, visualState) => setSelectedSeat({ ...seat, visualState })}
              />
            </div>

            <aside className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(27,65,58,0.06)] xl:sticky xl:top-4">
              <header className="border-b border-slate-100 px-4 py-4 sm:px-5">
                <h2 className="text-sm font-semibold text-slate-800">
                  {selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Seat Details"}
                </h2>
              </header>
              {selectedSeat ? (
                <div className="space-y-4 p-4 text-xs sm:p-5">
                  <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3">
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Branch:</span><strong className="truncate text-right">{selectedSeat.branches?.name ?? activeBranch?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Floor:</span><strong className="truncate text-right">{selectedSeat.study_halls?.floors?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Study Hall:</span><strong className="truncate text-right">{selectedSeat.study_halls?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Seat Type:</span><strong className="truncate text-right capitalize">{selectedSeat.seat_type?.replaceAll("_", " ") ?? "—"}</strong></div>
                    <div className="col-span-2 flex items-center justify-between gap-2"><span className="text-slate-500">Status:</span><StatusBadge status={selectedSeat.visualState}/></div>
                  </div>

                  {selectedAlloc ? (
                    <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                      <p className="font-semibold text-slate-800">Allocated Student Details</p>
                      <p>Student: <strong>{selectedAlloc.students?.users?.full_name ?? "—"}</strong> ({selectedAlloc.students?.enrollment_no ?? "—"})</p>
                      <p>Allocation Window: <strong>{selectedAlloc.start_date} → {selectedAlloc.end_date}</strong></p>
                      <p>Membership Validity: <strong>{selectedAlloc.students?.memberships?.[0]?.end_date ?? "Check Membership"}</strong></p>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-slate-500">
                      No active student allocation on this seat.
                    </p>
                  )}

                  {!selectedAlloc && (
                    <button onClick={() => {
                      setErrorMsg("");
                      setAllocForm((form) => ({ ...form, seat_id: selectedSeat.id }));
                      setShowAlloc(true);
                    }} className="w-full rounded-lg bg-[#01526D] py-2 font-semibold text-white hover:bg-[#013F55]">
                      Allocate This Seat
                    </button>
                  )}
                </div>
              ) : (
                <p className="p-5 text-center text-xs text-slate-500">Select a seat in the matrix to view its details.</p>
              )}
            </aside>
          </div>
        )}
      </>}

      <Modal open={showAlloc} onClose={() => setShowAlloc(false)} title="Allocate Seat (Active Members Only)" maxWidth="max-w-md">
        <form onSubmit={allocateSeat} className="space-y-3 text-sm">
          {errorMsg && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{errorMsg}</div>}
          <PillSelect required value={allocForm.seat_id} onChange={(e) => setAllocForm({ ...allocForm, seat_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Seat...</option>
            {seats.filter((s) => s.current_status !== "maintenance").map((s) => (<option key={s.id} value={s.id}>{s.seat_number} ({s.study_halls?.name})</option>))}
          </PillSelect>
          <PillSelect required value={allocForm.student_id} onChange={(e) => setAllocForm({ ...allocForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Approved Student...</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
          </PillSelect>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={allocForm.start_date} onChange={(e) => setAllocForm({ ...allocForm, start_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
            <input type="date" required value={allocForm.end_date} onChange={(e) => setAllocForm({ ...allocForm, end_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <button type="submit" className="w-full rounded-lg bg-[#01526D] py-2 text-xs font-semibold text-white">Confirm Allocation</button>
        </form>
      </Modal>
    </div>);
}
