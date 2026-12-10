"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Armchair, ArrowRightLeft, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";

export default function StudentSeatBookingPage() {
  const { ctx } = useStudentContext();
  const [halls, setHalls] = useState([]);
  const [seats, setSeats] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [myAllocations, setMyAllocations] = useState([]);
  const [hasActiveMem, setHasActiveMem] = useState(false);
  const [hallFilter, setHallFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const [selectedSeat, setSelectedSeat] = useState(null);
  const [bookDates, setBookDates] = useState({
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    allocation_type: "monthly_allocation",
  });
  const [changeReason, setChangeReason] = useState("");
  const [showChangeModal, setShowChangeModal] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);

    const [hlRes, stRes, alRes, myAlRes, memRes] = await Promise.all([
      supabase.from("study_halls").select("*, floors(name)").eq("branch_id", ctx.branchId).is("deleted_at", null),
      supabase.from("seats").select("*, study_halls(name, floors(name))").eq("branch_id", ctx.branchId).is("deleted_at", null).order("seat_number"),
      supabase.from("seat_allocations").select("id, seat_id, status, start_date, end_date").eq("branch_id", ctx.branchId).in("status", ["booked", "active"]).gte("end_date", today),
      supabase.from("seat_allocations").select("*, seats(seat_number, study_halls(name))").eq("student_id", ctx.studentId).order("created_at", { ascending: false }),
      supabase.from("memberships").select("id").eq("student_id", ctx.studentId).eq("status", "active").gte("end_date", today).limit(1),
    ]);

    setHalls(hlRes.data ?? []);
    setSeats(stRes.data ?? []);
    setAllocations(alRes.data ?? []);
    setMyAllocations(myAlRes.data ?? []);
    setHasActiveMem((memRes.data ?? []).length > 0);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getVisualState = (seat) => {
    if (seat.current_status === "maintenance") return "maintenance";
    if (seat.current_status === "occupied") return "occupied";
    if (seat.current_status === "reserved" || allocations.some((a) => a.seat_id === seat.id)) return "booked";
    return "available";
  };

  const seatStyles = {
    available: "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    occupied: "border-rose-300 bg-rose-100 text-rose-900 cursor-not-allowed opacity-85",
    booked: "border-amber-300 bg-amber-50 text-amber-800 cursor-not-allowed opacity-85",
    maintenance: "border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed opacity-75",
  };

  const bookSeat = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    if (!bookDates.start_date || !bookDates.end_date || bookDates.end_date < bookDates.start_date) {
      setErr("End date must be on or after the start date.");
      return;
    }
    if (bookDates.start_date < new Date().toISOString().slice(0, 10)) {
      setErr("Start date cannot be in the past.");
      return;
    }
    if (bookDates.allocation_type === "daily_booking" && bookDates.start_date !== bookDates.end_date) {
      setErr("A daily booking must use the same start and end date.");
      return;
    }
    if (!hasActiveMem) {
      setErr("Only students with an active membership can book a seat.");
      return;
    }
    const alreadyActive = myAllocations.some((a) => ["booked", "active"].includes(a.status) && a.end_date >= new Date().toISOString().slice(0, 10));
    if (alreadyActive) {
      setErr("You already have an active seat allocation. Cancel or request a seat change instead.");
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.from("seat_allocations").insert({
      branch_id: ctx.branchId,
      seat_id: selectedSeat.id,
      student_id: ctx.studentId,
      allocation_type: bookDates.allocation_type,
      start_date: bookDates.start_date,
      end_date: bookDates.end_date,
      status: "booked",
    });

    if (error) {
      setErr(error.message.includes("exclude") ? "This seat is already booked for overlapping dates." : error.message);
      return;
    }
    setMsg(`Seat ${selectedSeat.seat_number} booked successfully!`);
    setSelectedSeat(null);
    loadData();
  };

  const cancelBooking = async (alloc) => {
    setErr("");
    setMsg("");
    const supabase = createClient();
    const { error } = await supabase.from("seat_allocations").update({ status: "cancelled" }).eq("id", alloc.id);
    if (error) {
      setErr(error.message);
      return;
    }
    setMsg(`Booking for Seat ${alloc.seats?.seat_number} cancelled.`);
    loadData();
  };

  const requestSeatChange = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const activeAlloc = myAllocations.find((a) => ["booked", "active"].includes(a.status));
    if (!activeAlloc || !selectedSeat) return;
    if (!changeReason.trim()) {
      setErr("Please enter a reason for the seat change.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("seat_change_requests").insert({
      branch_id: ctx.branchId,
      student_id: ctx.studentId,
      current_allocation_id: activeAlloc.id,
      requested_seat_id: selectedSeat.id,
      reason: changeReason.trim(),
      status: "pending",
    });
    if (error) {
      setErr(error.message);
      return;
    }
    setShowChangeModal(false);
    setSelectedSeat(null);
    setChangeReason("");
    setMsg("Seat change request submitted to your Librarian.");
  };

  const activeAlloc = myAllocations.find((a) => ["booked", "active"].includes(a.status) && a.end_date >= new Date().toISOString().slice(0, 10));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Study Hall & Seat Booking"
        description={`Real-time seat availability for ${ctx?.branch?.name}`}
        actions={
          <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium">
            <option value="all">All Study Halls</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        }
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-white p-4 text-xs font-medium">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500" /> Available (Click to Book)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500" /> Occupied</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-400" /> Booked</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-400" /> Maintenance</span>
      </div>

      {/* Active Seat Card */}
      {activeAlloc && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs">
          <div>
            <p className="font-bold text-indigo-900">Your Current Seat: {activeAlloc.seats?.seat_number} ({activeAlloc.seats?.study_halls?.name})</p>
            <p className="text-indigo-700">Valid: {activeAlloc.start_date} → {activeAlloc.end_date}</p>
          </div>
          <button onClick={() => cancelBooking(activeAlloc)} className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">
            <XCircle className="h-3.5 w-3.5" /> Cancel Booking
          </button>
        </div>
      )}

      {loading ? <LoadingState /> : (
        <div className="space-y-6">
          {halls.filter((h) => hallFilter === "all" || h.id === hallFilter).map((h) => {
            const hallSeats = seats.filter((s) => s.study_hall_id === h.id);
            return (
              <div key={h.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-xs font-semibold text-indigo-600">{h.floors?.name}</span>
                    <h2 className="text-base font-bold text-slate-900">{h.name}</h2>
                  </div>
                  <span className="text-xs text-slate-500">{h.has_ac ? "AC" : "Non-AC"} · {h.has_wifi ? "Wi-Fi" : "No Wi-Fi"}</span>
                </div>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                  {hallSeats.map((s) => {
                    const vis = getVisualState(s);
                    return (
                      <button
                        key={s.id}
                        disabled={vis !== "available"}
                        onClick={() => { setErr(""); setSelectedSeat(s); }}
                        className={`flex flex-col items-center rounded-xl border-2 p-3 transition-all ${seatStyles[vis]}`}
                      >
                        <Armchair className="h-5 w-5" />
                        <span className="mt-1 text-xs font-bold">{s.seat_number}</span>
                        <span className="text-[10px] capitalize opacity-75">{s.seat_type.replace("_", " ")}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-3 text-sm font-bold text-slate-900">My Seat Booking History</h2>
        <div className="divide-y divide-slate-100 text-xs">
          {myAllocations.length === 0 ? <p className="text-slate-400">No bookings yet.</p> : myAllocations.map((a) => (
            <div key={a.id} className="flex items-center justify-between py-2">
              <div>
                <p className="font-semibold">Seat {a.seats?.seat_number} — {a.seats?.study_halls?.name}</p>
                <p className="text-slate-500">{a.start_date} → {a.end_date}</p>
              </div>
              <StatusBadge status={a.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Book or Request Change Modal */}
      <Modal open={!!selectedSeat} onClose={() => setSelectedSeat(null)} title={selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Book Seat"} maxWidth="max-w-md">
        {selectedSeat && (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-slate-600">
              {selectedSeat.study_halls?.name} ({selectedSeat.study_halls?.floors?.name}) · Type: <strong className="capitalize">{selectedSeat.seat_type.replace("_", " ")}</strong>
            </p>
            {activeAlloc ? (
              <div className="space-y-3">
                <p className="text-xs text-amber-700">You already have Seat {activeAlloc.seats?.seat_number}. Would you like to request a seat change to {selectedSeat.seat_number}?</p>
                <textarea rows={2} placeholder="Reason for seat change..." value={changeReason} onChange={(e) => setChangeReason(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <button onClick={requestSeatChange} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white">
                  <ArrowRightLeft className="h-3.5 w-3.5" /> Request Seat Change
                </button>
              </div>
            ) : (
              <form onSubmit={bookSeat} className="space-y-3">
                <select value={bookDates.allocation_type} onChange={(e) => setBookDates({ ...bookDates, allocation_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                  <option value="monthly_allocation">Monthly Allocation</option>
                  <option value="daily_booking">Daily Booking</option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" required value={bookDates.start_date} onChange={(e) => setBookDates({ ...bookDates, start_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input type="date" required value={bookDates.end_date} onChange={(e) => setBookDates({ ...bookDates, end_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <button type="submit" className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                  Confirm Seat Booking
                </button>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
