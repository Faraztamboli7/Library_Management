"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Armchair, Plus, CheckCircle2, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";

export default function StaffStudyHallsPage() {
  const { branchId, ctx } = useStaffContext();
  const [halls, setHalls] = useState<any[]>([]);
  const [seats, setSeats] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSeat, setSelectedSeat] = useState<any | null>(null);
  const [showAlloc, setShowAlloc] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [allocForm, setAllocForm] = useState({
    seat_id: "",
    student_id: "",
    allocation_type: "monthly_allocation",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const loadData = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const [hl, st, al, rq, stu] = await Promise.all([
      supabase.from("study_halls").select("*, floors(name)").eq("branch_id", branchId).is("deleted_at", null),
      supabase.from("seats").select("*, study_halls(name, floors(name))").eq("branch_id", branchId).is("deleted_at", null).order("seat_number"),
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

  const getVisualState = (seat: any) => {
    if (seat.current_status === "maintenance") return "maintenance";
    if (seat.current_status === "occupied") return "occupied";
    if (seat.current_status === "reserved" || allocations.some((a) => a.seat_id === seat.id)) return "booked";
    return "available";
  };

  const seatStyles: Record<string, string> = {
    available: "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    occupied: "border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200",
    booked: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
    maintenance: "border-slate-300 bg-slate-200 text-slate-600 hover:bg-slate-300",
  };

  const allocateSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    const stu = students.find((s) => s.id === allocForm.student_id);
    const hasMem = (stu?.memberships ?? []).some((m: any) => m.status === "active" && m.end_date >= new Date().toISOString().slice(0, 10));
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
    setShowAlloc(false);
    loadData();
  };

  const handleSeatChange = async (req: any, approve: boolean) => {
    const supabase = createClient();
    await supabase
      .from("seat_change_requests")
      .update({ status: approve ? "approved" : "rejected", reviewed_by: ctx?.userId, reviewed_at: new Date().toISOString() })
      .eq("id", req.id);
    if (approve) {
      await supabase.from("seat_allocations").update({ seat_id: req.requested_seat_id }).eq("id", req.current_allocation_id);
    }
    loadData();
  };

  const selectedAlloc = selectedSeat ? allocations.find((a) => a.seat_id === selectedSeat.id) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Study Halls & Seat Matrix"
        description="Allocate seats, manage seat change requests, and monitor live occupancy (double-booking protected)"
        actions={
          <button onClick={() => { setErrorMsg(""); setShowAlloc(true); }} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            <Plus className="h-4 w-4" /> Allocate Seat
          </button>
        }
      />

      {requests.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase text-amber-900">Pending Seat Change Requests ({requests.length})</h3>
          {requests.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-lg bg-white p-3 text-xs">
              <span><strong>{r.students?.users?.full_name}</strong> requests Seat <strong>{r.seats?.seat_number}</strong> — {r.reason}</span>
              <div className="flex gap-2">
                <button onClick={() => handleSeatChange(r, true)} className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-white"><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>
                <button onClick={() => handleSeatChange(r, false)} className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-white"><XCircle className="h-3.5 w-3.5" /> Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? <LoadingState /> : (
        <div className="space-y-6">
          {halls.map((h) => {
            const hallSeats = seats.filter((s) => s.study_hall_id === h.id);
            return (
              <div key={h.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-xs font-semibold text-emerald-700">{h.floors?.name}</span>
                    <h2 className="text-base font-bold text-slate-900">{h.name}</h2>
                  </div>
                  <span className="text-xs text-slate-500">Seats: {hallSeats.length} / {h.total_capacity}</span>
                </div>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                  {hallSeats.map((s) => {
                    const vis = getVisualState(s);
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSelectedSeat({ ...s, visualState: vis })}
                        className={`flex flex-col items-center rounded-xl border-2 p-3 transition-all ${seatStyles[vis]}`}
                      >
                        <Armchair className="h-5 w-5" />
                        <span className="mt-1 text-xs font-bold">{s.seat_number}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={!!selectedSeat} onClose={() => setSelectedSeat(null)} title={selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Seat"} maxWidth="max-w-md">
        {selectedSeat && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
              <div>Hall: <strong>{selectedSeat.study_halls?.name}</strong></div>
              <div>Floor: <strong>{selectedSeat.study_halls?.floors?.name}</strong></div>
              <div>Type: <strong className="capitalize">{selectedSeat.seat_type}</strong></div>
              <div>Status: <StatusBadge status={selectedSeat.visualState} /></div>
            </div>
            {selectedAlloc ? (
              <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                <p>Student: <strong>{selectedAlloc.students?.users?.full_name}</strong> ({selectedAlloc.students?.enrollment_no})</p>
                <p>Dates: <strong>{selectedAlloc.start_date} → {selectedAlloc.end_date}</strong></p>
                <p>Membership Valid Till: <strong>{selectedAlloc.students?.memberships?.[0]?.end_date ?? "—"}</strong></p>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAllocForm((f) => ({ ...f, seat_id: selectedSeat.id }));
                  setSelectedSeat(null);
                  setShowAlloc(true);
                }}
                className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white"
              >
                Allocate This Seat
              </button>
            )}
          </div>
        )}
      </Modal>

      <Modal open={showAlloc} onClose={() => setShowAlloc(false)} title="Allocate Seat (Active Members Only)" maxWidth="max-w-md">
        <form onSubmit={allocateSeat} className="space-y-3 text-sm">
          {errorMsg && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{errorMsg}</div>}
          <select required value={allocForm.seat_id} onChange={(e) => setAllocForm({ ...allocForm, seat_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Seat...</option>
            {seats.filter((s) => s.current_status !== "maintenance").map((s) => (
              <option key={s.id} value={s.id}>{s.seat_number} ({s.study_halls?.name})</option>
            ))}
          </select>
          <select required value={allocForm.student_id} onChange={(e) => setAllocForm({ ...allocForm, student_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
            <option value="">Select Approved Student...</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.users?.full_name} ({s.enrollment_no})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required value={allocForm.start_date} onChange={(e) => setAllocForm({ ...allocForm, start_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input type="date" required value={allocForm.end_date} onChange={(e) => setAllocForm({ ...allocForm, end_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <button type="submit" className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white">Confirm Allocation</button>
        </form>
      </Modal>
    </div>
  );
}
