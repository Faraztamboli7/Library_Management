"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, LoadingState, PillSelect } from "@/components/ui";
import SeatFloorMap, { SeatAvailabilityLegend } from "@/components/SeatFloorMap";
import SeatMapFilters from "@/components/SeatMapFilters";

export default function StudentSeatBookingPage() {
  const { ctx } = useStudentContext();
  const [halls, setHalls] = useState([]);
  const [seats, setSeats] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [myAllocations, setMyAllocations] = useState([]);
  const [hasActiveMem, setHasActiveMem] = useState(false);
  const [hallFilter, setHallFilter] = useState("all");
  const [activeTab, setActiveTab] = useState("availability");
  const [loading, setLoading] = useState(true);

  const [selectedSeat, setSelectedSeat] = useState(null);
  const [bookDates, setBookDates] = useState({
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    allocation_type: "monthly_allocation",
  });
  const [changeReason, setChangeReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);

    const [hlRes, stRes, alRes, myAlRes, memRes] = await Promise.all([
      supabase.from("study_halls").select("*, branches(code, name), floors(floor_number, name)").eq("branch_id", ctx.branchId).is("deleted_at", null),
      supabase.from("seats").select("*, branches(code, name), study_halls(name, floors(floor_number, name))").eq("branch_id", ctx.branchId).is("deleted_at", null).order("seat_number"),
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
      setErr(error.code === "23P01" || /exclusion constraint/i.test(error.message)
        ? "This seat is already booked for overlapping dates."
        : error.message);
      return;
    }
    setMsg(`Seat ${selectedSeat.seat_number} booked successfully!`);
    await triggerNotificationEvent({
      eventType: "seat_booked",
      title: `Seat ${selectedSeat.seat_number} booked`,
      message: `${ctx.fullName ?? "Student"} booked Seat ${selectedSeat.seat_number} (${bookDates.start_date} to ${bookDates.end_date}).`,
      branchId: ctx.branchId,
      targetRoleCode: "staff",
    });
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
    await triggerNotificationEvent({
      eventType: "seat_change_requested",
      title: `Seat change request – ${ctx.fullName ?? "Student"}`,
      message: `${ctx.fullName ?? "Student"} requested Seat ${selectedSeat.seat_number}: ${changeReason.trim()}`,
      branchId: ctx.branchId,
      targetRoleCode: "staff",
    });
    setSelectedSeat(null);
    setChangeReason("");
    setMsg("Seat change request submitted to your Librarian.");
  };

  const activeAlloc = myAllocations.find((a) => ["booked", "active"].includes(a.status) && a.end_date >= new Date().toISOString().slice(0, 10));
  const filteredHalls = halls.filter((hall) => hallFilter === "all" || hall.id === hallFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Study Hall & Seat Booking"
        description={`Real-time seat availability for ${ctx?.branch?.name}`}
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}

      <div role="tablist" aria-label="Study hall and seat booking sections" className="flex w-full max-w-[360px] gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        <button type="button" role="tab" aria-selected={activeTab === "availability"} onClick={() => setActiveTab("availability")} className={`inline-flex h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "availability" ? "bg-[#E6F4F2] text-[#005F5B]" : "text-slate-600 hover:bg-slate-50"}`}>Seat Availability</button>
        <button type="button" role="tab" aria-selected={activeTab === "bookings"} onClick={() => setActiveTab("bookings")} className={`inline-flex h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition ${activeTab === "bookings" ? "bg-[#E6F4F2] text-[#005F5B]" : "text-slate-600 hover:bg-slate-50"}`}>My Bookings</button>
      </div>

      {activeTab === "availability" && <>
        <SeatMapFilters
          branchLabel={ctx?.branch?.code ? `${ctx.branch.code} — ${ctx.branch.name}` : ctx?.branch?.name ?? "Current Branch"}
          halls={halls}
          hallFilter={hallFilter}
          onHallChange={(event) => {
            setHallFilter(event.target.value);
            setSelectedSeat(null);
          }}
          onRefresh={loadData}
        />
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
          <div className="space-y-4">
            <SeatAvailabilityLegend />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
              <div className="min-w-0">
                <SeatFloorMap
                  halls={filteredHalls}
                  seats={seats}
                  getVisualState={getVisualState}
                  unavailableDisabled
                  showLegend={false}
                  selectedSeatId={selectedSeat?.id}
                  onSeatSelect={(seat, visualState) => { setErr(""); setSelectedSeat({ ...seat, visualState }); }}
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
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Branch:</span><strong className="truncate text-right">{selectedSeat.branches?.name ?? ctx?.branch?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Floor:</span><strong className="truncate text-right">{selectedSeat.study_halls?.floors?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Study Hall:</span><strong className="truncate text-right">{selectedSeat.study_halls?.name ?? "—"}</strong></div>
                    <div className="flex min-w-0 items-center justify-between gap-2"><span className="shrink-0 text-slate-500">Seat Type:</span><strong className="truncate text-right capitalize">{selectedSeat.seat_type?.replaceAll("_", " ") ?? "—"}</strong></div>
                    <div className="col-span-2 flex items-center justify-between gap-2"><span className="text-slate-500">Status:</span><StatusBadge status={selectedSeat.visualState}/></div>
                  </div>

                  {activeAlloc ? (
                    <form onSubmit={requestSeatChange} className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p className="text-xs text-amber-800">
                        Your current seat is {activeAlloc.seats?.seat_number}. Request a change to Seat {selectedSeat.seat_number}.
                      </p>
                      <label className="block text-xs font-medium text-slate-700">
                        Reason for seat change
                        <textarea required rows={3} value={changeReason} onChange={(event) => setChangeReason(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"/>
                      </label>
                      <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
                        <ArrowRightLeft className="h-3.5 w-3.5"/> Request Seat Change
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={bookSeat} className="space-y-3">
                      {!hasActiveMem && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">An active membership is required to book a seat.</p>}
                      <PillSelect aria-label="Booking duration" value={bookDates.allocation_type} onChange={(event) => setBookDates({ ...bookDates, allocation_type: event.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                        <option value="monthly_allocation">Monthly Allocation</option>
                        <option value="daily_booking">Daily Booking</option>
                      </PillSelect>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="space-y-1 text-[11px] font-medium text-slate-600">Start date
                          <input type="date" required value={bookDates.start_date} onChange={(event) => setBookDates({ ...bookDates, start_date: event.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"/>
                        </label>
                        <label className="space-y-1 text-[11px] font-medium text-slate-600">End date
                          <input type="date" required value={bookDates.end_date} onChange={(event) => setBookDates({ ...bookDates, end_date: event.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"/>
                        </label>
                      </div>
                      <button type="submit" disabled={!hasActiveMem} className="w-full rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47] disabled:cursor-not-allowed disabled:opacity-50">
                        Confirm Seat Booking
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <p className="p-5 text-center text-xs text-slate-500">Select an available seat in the matrix to view details and continue.</p>
              )}
            </aside>
            </div>
          </div>
        )}
      </>}

      {/* Booking History */}
      {activeTab === "bookings" && <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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
      </div>}

    </div>
  );
}
