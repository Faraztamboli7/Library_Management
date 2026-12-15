"use client";
import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Wrench } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, StatusBadge, LoadingState, EmptyState } from "@/components/ui";
import SeatFloorMap from "@/components/SeatFloorMap";
export default function StudyHallsPage() {
    const [branches, setBranches] = useState([]);
    const [halls, setHalls] = useState([]);
    const [seats, setSeats] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [attendance, setAttendance] = useState([]);
    const [loading, setLoading] = useState(true);
    const [branchFilter, setBranchFilter] = useState("all");
    const [hallFilter, setHallFilter] = useState("all");
    const [selectedSeat, setSelectedSeat] = useState(null);
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const [brRes, hlRes, stRes, alRes, attRes] = await Promise.all([
            supabase.from("branches").select("id, code, name").is("deleted_at", null).eq("is_active", true),
            supabase.from("study_halls").select("*, branches(code, name), floors(floor_number, name)").is("deleted_at", null),
            supabase.from("seats").select("*, branches(code, name), study_halls(name, floors(floor_number, name))").is("deleted_at", null).order("seat_number"),
            supabase
                .from("seat_allocations")
                .select("*, students(id, enrollment_no, users(full_name, phone), memberships(end_date, status))")
                .in("status", ["booked", "active"])
                .gte("end_date", today),
            supabase
                .from("student_attendance")
                .select("*, students(enrollment_no, users(full_name))")
                .eq("attendance_date", today)
                .eq("status", "checked_in"),
        ]);
        const brList = brRes.data ?? [];
        setBranches(brList);
        setHalls(hlRes.data ?? []);
        setSeats(stRes.data ?? []);
        setAllocations(alRes.data ?? []);
        setAttendance(attRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
        const supabase = createClient();
        const channel = supabase
            .channel("seat-matrix-realtime")
            .on("postgres_changes", { event: "*", schema: "public", table: "seats" }, () => loadData())
            .on("postgres_changes", { event: "*", schema: "public", table: "student_attendance" }, () => loadData())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [loadData]);
    const getSeatVisualState = (seat) => {
        if (seat.current_status === "maintenance")
            return "maintenance";
        if (seat.current_status === "occupied")
            return "occupied";
        const activeAlloc = allocations.find((a) => a.seat_id === seat.id);
        if (seat.current_status === "reserved" || activeAlloc)
            return "booked";
        return "available";
    };
    const toggleMaintenance = async (seat) => {
        const supabase = createClient();
        const nextStatus = seat.current_status === "maintenance" ? "available" : "maintenance";
        await supabase.from("seats").update({ current_status: nextStatus }).eq("id", seat.id);
        setSelectedSeat(null);
        loadData();
    };
    useEffect(() => {
        if (branchFilter !== "all" && !branches.some((branch) => branch.id === branchFilter)) {
            setBranchFilter("all");
            setHallFilter("all");
            return;
        }
        if (hallFilter !== "all" && !halls.some((hall) =>
            hall.id === hallFilter
            && (branchFilter === "all" || hall.branch_id === branchFilter)
            && branches.some((branch) => branch.id === hall.branch_id)
        )) {
            setHallFilter("all");
        }
    }, [branches, branchFilter, hallFilter, halls]);
    const activeHalls = halls.filter((hall) => branches.some((branch) => branch.id === hall.branch_id));
    const relevantHalls = activeHalls.filter((hall) => branchFilter === "all" || hall.branch_id === branchFilter);
    const filteredHalls = relevantHalls.filter((hall) => hallFilter === "all" || hall.id === hallFilter);
    const selectedAlloc = selectedSeat ? allocations.find((a) => a.seat_id === selectedSeat.id) : null;
    const selectedCheckIn = selectedSeat ? attendance.find((a) => a.seat_id === selectedSeat.id) : null;
    const pillClass = (selected) => `shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08645B] ${
        selected
            ? "border-[#08645B] bg-[#08645B] text-white shadow-sm"
            : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50"
    }`;

    return (<div className="space-y-5">
      <PageHeader title="Study Hall & Visual Seat Matrix" description="Real-time multi-branch seat occupancy monitoring with automatic check-in/check-out status updates" />

      <section aria-label="Branch selection" className="rounded-xl border border-slate-200 bg-white p-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Branches</h2>
          <button onClick={loadData} disabled={loading} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50" title="Refresh branch, hall, and seat data" aria-label="Refresh branch, hall, and seat data">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}/>
            Refresh
          </button>
        </div>
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button type="button" aria-pressed={branchFilter === "all"} onClick={() => { setBranchFilter("all"); setHallFilter("all"); }} className={pillClass(branchFilter === "all")}>
            All Branches <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${branchFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>{branches.length}</span>
          </button>
          {branches.map((branch) => (
            <button key={branch.id} type="button" aria-pressed={branchFilter === branch.id} onClick={() => { setBranchFilter(branch.id); setHallFilter("all"); }} className={pillClass(branchFilter === branch.id)} title={branch.code ? `${branch.name} · ${branch.code}` : branch.name}>
              {branch.name}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Study hall selection" className="rounded-xl border border-slate-200 bg-white p-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
        <h2 className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Study Halls</h2>
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button type="button" aria-pressed={hallFilter === "all"} onClick={() => setHallFilter("all")} className={pillClass(hallFilter === "all")}>
            All Halls <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${hallFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>{relevantHalls.length}</span>
          </button>
          {relevantHalls.map((hall) => (
            <button key={hall.id} type="button" aria-pressed={hallFilter === hall.id} onClick={() => setHallFilter(hall.id)} className={pillClass(hallFilter === hall.id)} title={`${hall.branches?.name ?? ""}${hall.branches?.code ? ` · ${hall.branches.code}` : ""}`}>
              {hall.name}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <LoadingState />
      ) : filteredHalls.length === 0 ? (
        <EmptyState title="No study halls found" description={relevantHalls.length === 0 ? "There are no study halls for the selected branch." : "No study halls match the current selection."} />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
          <div className="min-w-0">
            <SeatFloorMap
              halls={filteredHalls}
              seats={seats}
              getVisualState={getSeatVisualState}
              selectedSeatId={selectedSeat?.id}
              onSeatSelect={(seat, visualState) => setSelectedSeat({ ...seat, visualState })}
            />
          </div>

          <aside className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(27,65,58,0.06)] xl:sticky xl:top-4 xl:mt-[54px]">
            <header className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <h2 className="text-sm font-semibold text-slate-800">
                {selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Seat Details"}
              </h2>
            </header>
            {selectedSeat && (
              <div className="space-y-4 p-4 text-xs sm:p-5">
                <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3">
                  <div><span className="text-slate-500">Branch:</span> <strong className="block">{selectedSeat.branches?.name}</strong></div>
                  <div><span className="text-slate-500">Floor:</span> <strong className="block">{selectedSeat.study_halls?.floors?.name}</strong></div>
                  <div><span className="text-slate-500">Study Hall:</span> <strong className="block">{selectedSeat.study_halls?.name}</strong></div>
                  <div><span className="text-slate-500">Status:</span> <div className="mt-0.5"><StatusBadge status={selectedSeat.visualState}/></div></div>
                </div>

                {selectedAlloc ? (<div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                    <p className="font-semibold text-slate-800">Allocated Student Details</p>
                    <p>Student: <strong>{selectedAlloc.students?.users?.full_name}</strong> ({selectedAlloc.students?.enrollment_no})</p>
                    <p>Booking Type: <strong className="capitalize">{selectedAlloc.allocation_type.replace("_", " ")}</strong></p>
                    <p>Allocation Window: <strong>{selectedAlloc.start_date} → {selectedAlloc.end_date}</strong></p>
                    <p>Membership Validity: <strong>{selectedAlloc.students?.memberships?.[0]?.end_date ?? "Check Membership"}</strong></p>
                    {selectedCheckIn && (<p className="text-emerald-700">Checked-In At: <strong>{new Date(selectedCheckIn.check_in_at).toLocaleTimeString()}</strong></p>)}
                  </div>) : (<p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-slate-500">
                    No active student allocation on this seat.
                  </p>)}

                <div className="flex justify-end gap-2 pt-2">
                  <button onClick={() => toggleMaintenance(selectedSeat)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Wrench className="h-3.5 w-3.5"/>
                    {selectedSeat.current_status === "maintenance" ? "Mark Available" : "Mark Maintenance"}
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

    </div>);
}
