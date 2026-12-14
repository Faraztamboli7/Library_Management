"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Layers, Wrench, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";
import SeatFloorMap from "@/components/SeatFloorMap";
export default function StudyHallsPage() {
    const [branches, setBranches] = useState([]);
    const [floors, setFloors] = useState([]);
    const [halls, setHalls] = useState([]);
    const [seats, setSeats] = useState([]);
    const [allocations, setAllocations] = useState([]);
    const [attendance, setAttendance] = useState([]);
    const [loading, setLoading] = useState(true);
    const [branchFilter, setBranchFilter] = useState("all");
    const [hallFilter, setHallFilter] = useState("all");
    const [selectedSeat, setSelectedSeat] = useState(null);
    const [showFloorModal, setShowFloorModal] = useState(false);
    const [showSeatModal, setShowSeatModal] = useState(false);
    const [floorForm, setFloorForm] = useState({
        branch_id: "",
        floor_number: "1",
        name: "",
        hall_name: "",
        seat_count: "40",
        has_ac: true,
        has_wifi: true,
    });
    const [floorError, setFloorError] = useState("");
    const [savingFloor, setSavingFloor] = useState(false);
    const [seatForm, setSeatForm] = useState({ study_hall_id: "", prefix: "A-", start_num: "1", count: "5", seat_type: "regular" });
    const loadData = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const [brRes, flRes, hlRes, stRes, alRes, attRes] = await Promise.all([
            supabase.from("branches").select("id, code, name").is("deleted_at", null).eq("is_active", true),
            supabase.from("floors").select("*, branches(code)").order("floor_number"),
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
        setFloors(flRes.data ?? []);
        setHalls(hlRes.data ?? []);
        setSeats(stRes.data ?? []);
        setAllocations(alRes.data ?? []);
        setAttendance(attRes.data ?? []);
        if (brList.length > 0 && !floorForm.branch_id) {
            setFloorForm((f) => ({ ...f, branch_id: brList[0].id }));
        }
        setLoading(false);
    }, [floorForm.branch_id]);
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
    const nextFloorNumber = (branchId, floorRows = floors) => Math.max(
        0,
        ...floorRows.filter((floor) => floor.branch_id === branchId).map((floor) => Number(floor.floor_number)),
    ) + 1;
    const openFloorModal = async () => {
        const branchId = branchFilter === "all" ? branches[0]?.id ?? "" : branchFilter;
        let branchFloors = floors;
        let lookupError = "";
        if (branchId) {
            const { data, error } = await createClient()
                .from("floors")
                .select("branch_id, floor_number")
                .eq("branch_id", branchId);
            if (error) {
                lookupError = `Could not check existing floors: ${error.message}`;
            } else {
                branchFloors = data ?? [];
            }
        }
        setFloorForm({
            branch_id: branchId,
            floor_number: branchId ? String(nextFloorNumber(branchId, branchFloors)) : "1",
            name: "",
            hall_name: "",
            seat_count: "40",
            has_ac: true,
            has_wifi: true,
        });
        setFloorError(lookupError);
        setShowFloorModal(true);
    };
    const createFloorWithHall = async (e) => {
        e.preventDefault();
        const floorNumber = Number(floorForm.floor_number);
        const seatCount = Number(floorForm.seat_count);
        if (!Number.isInteger(floorNumber) || floorNumber < 0 || floorNumber > 32767) {
            setFloorError("Enter a floor number from 0 to 32767.");
            return;
        }
        if (!Number.isSafeInteger(seatCount) || seatCount < 1 || seatCount > 10000) {
            setFloorError("Enter a number of seats from 1 to 10000.");
            return;
        }
        if (!floorForm.name.trim() || !floorForm.hall_name.trim()) {
            setFloorError("Enter both a floor name and a hall name.");
            return;
        }

        setSavingFloor(true);
        setFloorError("");
        const supabase = createClient();
        const { data: branchFloors, error: floorLookupError } = await supabase
            .from("floors")
            .select("branch_id, floor_number")
            .eq("branch_id", floorForm.branch_id);
        if (floorLookupError) {
            setFloorError(`Could not verify the floor number: ${floorLookupError.message}`);
            setSavingFloor(false);
            return;
        }
        if ((branchFloors ?? []).some((floor) => Number(floor.floor_number) === floorNumber)) {
            const suggestedNumber = nextFloorNumber(floorForm.branch_id, branchFloors ?? []);
            setFloorError(`Floor ${floorNumber} already exists for this branch. Choose ${suggestedNumber} or another unused number.`);
            setSavingFloor(false);
            return;
        }

        const { data: floor, error: floorInsertError } = await supabase.from("floors")
            .insert({
                branch_id: floorForm.branch_id,
                floor_number: floorNumber,
                name: floorForm.name.trim(),
            })
            .select()
            .single();

        if (floorInsertError || !floor) {
            const isDuplicateFloor = floorInsertError?.code === "23505"
                && floorInsertError.message.includes("floors_branch_id_floor_number_key");
            setFloorError(isDuplicateFloor
                ? `Floor ${floorNumber} was just added for this branch. Refresh and choose another number.`
                : floorInsertError?.message ?? "Could not create the floor.");
            setSavingFloor(false);
            return;
        }

        const { data: hall, error: hallInsertError } = await supabase
            .from("study_halls")
            .insert({
                branch_id: floorForm.branch_id,
                floor_id: floor.id,
                name: floorForm.hall_name.trim(),
                total_capacity: seatCount,
                has_ac: floorForm.has_ac,
                has_wifi: floorForm.has_wifi,
            })
            .select()
            .single();

        if (hallInsertError || !hall) {
            const { error: cleanupError } = await supabase.from("floors").delete().eq("id", floor.id);
            setFloorError(cleanupError
                ? `Could not create the study hall: ${hallInsertError?.message ?? "Unknown error"}. The empty floor could not be removed: ${cleanupError.message}`
                : hallInsertError?.message ?? "Could not create the study hall.");
            setSavingFloor(false);
            return;
        }

        let seatInsertError = null;
        for (let start = 0; start < seatCount; start += 250) {
            const batchSize = Math.min(250, seatCount - start);
            const seatRows = Array.from({ length: batchSize }, (_, index) => ({
                branch_id: floorForm.branch_id,
                study_hall_id: hall.id,
                seat_number: `A-${String(start + index + 1).padStart(2, "0")}`,
                seat_type: "regular",
                current_status: "available",
            }));
            const { error } = await supabase.from("seats").insert(seatRows);
            if (error) {
                seatInsertError = error;
                break;
            }
        }

        if (seatInsertError) {
            const { error: hallCleanupError } = await supabase.from("study_halls").delete().eq("id", hall.id);
            const floorCleanupError = hallCleanupError
                ? null
                : (await supabase.from("floors").delete().eq("id", floor.id)).error;
            setFloorError(hallCleanupError || floorCleanupError
                ? `Could not create seats: ${seatInsertError.message}. Cleanup failed; please review the floor and hall records.`
                : `Could not create seats: ${seatInsertError.message}`);
            setSavingFloor(false);
            return;
        }

        await logAudit({ branchId: floorForm.branch_id, action: "INSERT", tableName: "study_halls", recordId: hall.id });
        await logAudit({ branchId: floorForm.branch_id, action: "INSERT", tableName: "seats", newValues: { count: seatCount, study_hall_id: hall.id } });
        setShowFloorModal(false);
        setSavingFloor(false);
        await loadData();
    };
    const createSeats = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        const hall = halls.find((h) => h.id === seatForm.study_hall_id);
        if (!hall)
            return;
        const start = Number(seatForm.start_num);
        const count = Number(seatForm.count);
        const rows = Array.from({ length: count }, (_, i) => ({
            branch_id: hall.branch_id,
            study_hall_id: hall.id,
            seat_number: `${seatForm.prefix}${String(start + i).padStart(2, "0")}`,
            seat_type: seatForm.seat_type,
            current_status: "available",
        }));
        await supabase.from("seats").insert(rows);
        await logAudit({ branchId: hall.branch_id, action: "INSERT", tableName: "seats", newValues: { count, study_hall_id: hall.id } });
        setShowSeatModal(false);
        loadData();
    };
    const toggleMaintenance = async (seat) => {
        const supabase = createClient();
        const nextStatus = seat.current_status === "maintenance" ? "available" : "maintenance";
        await supabase.from("seats").update({ current_status: nextStatus }).eq("id", seat.id);
        setSelectedSeat(null);
        loadData();
    };
    const filteredHalls = halls.filter((h) => (branchFilter === "all" || h.branch_id === branchFilter) && (hallFilter === "all" || h.id === hallFilter));
    const selectedAlloc = selectedSeat ? allocations.find((a) => a.seat_id === selectedSeat.id) : null;
    const selectedCheckIn = selectedSeat ? attendance.find((a) => a.seat_id === selectedSeat.id) : null;
    return (<div className="space-y-6">
      <PageHeader title="Study Hall & Visual Seat Matrix" description="Real-time multi-branch seat occupancy monitoring with automatic check-in/check-out status updates" actions={<div className="flex flex-wrap gap-2">
            <button onClick={openFloorModal} className="inline-flex items-center gap-1.5 rounded-lg bg-[#01526D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#013F55]">
              <Layers className="h-3.5 w-3.5"/> Add Floor
            </button>
            <button onClick={() => setShowSeatModal(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-3.5 w-3.5"/> Add Seats
            </button>
          </div>}/>

      {/* Legend & Filters */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500"/> Available</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500"/> Occupied (Checked-In)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-400"/> Booked / Allocated</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-400"/> Maintenance</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setHallFilter("all"); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
            <option value="all">All Branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
          </select>
          <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
            <option value="all">All Study Halls</option>
            {halls.filter((h) => branchFilter === "all" || h.branch_id === branchFilter).map((h) => (<option key={h.id} value={h.id}>{h.branches?.code} — {h.name}</option>))}
          </select>
          <button onClick={loadData} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50" title="Refresh">
            <RefreshCw className="h-3.5 w-3.5"/>
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : filteredHalls.length === 0 ? (
        <EmptyState title="No study halls found" description="Create a floor and study hall to configure seats." />
      ) : (
        <SeatFloorMap
          halls={filteredHalls}
          seats={seats}
          getVisualState={getSeatVisualState}
          onSeatSelect={(seat, visualState) => setSelectedSeat({ ...seat, visualState })}
        />
      )}

      {/* Seat Inspector Modal */}
      <Modal open={!!selectedSeat} onClose={() => setSelectedSeat(null)} title={selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Seat Details"} maxWidth="max-w-md">
        {selectedSeat && (<div className="space-y-4 text-xs">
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
          </div>)}
      </Modal>

      {/* Add Floor and Study Hall Modal */}
      <Modal open={showFloorModal} onClose={() => { if (!savingFloor) setShowFloorModal(false); }} title="Add Floor" maxWidth="max-w-lg">
        <form onSubmit={createFloorWithHall} className="space-y-4 text-sm">
          {floorError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{floorError}</p>}
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <select required value={floorForm.branch_id} onChange={async (e) => {
              const branchId = e.target.value;
              const { data, error } = await createClient().from("floors").select("branch_id, floor_number").eq("branch_id", branchId);
              if (error) {
                setFloorError(`Could not check existing floors: ${error.message}`);
                setFloorForm((current) => ({ ...current, branch_id: branchId }));
                return;
              }
              setFloorError("");
              setFloorForm((current) => ({ ...current, branch_id: branchId, floor_number: String(nextFloorNumber(branchId, data ?? [])) }));
            }} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Floor Number *</label>
              <input type="number" required min="0" max="32767" step="1" value={floorForm.floor_number} onChange={(e) => setFloorForm({ ...floorForm, floor_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Floor Name *</label>
              <input required maxLength={80} placeholder="e.g. 1st Floor" value={floorForm.name} onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Add Study Hall</h3>
              <p className="mt-0.5 text-xs text-slate-500">Seats will be created automatically for this hall.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Hall Name *</label>
                <input required maxLength={120} placeholder="e.g. MPSC Silent Hall" value={floorForm.hall_name} onChange={(e) => setFloorForm({ ...floorForm, hall_name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Number of Seats *</label>
                <input type="number" required min="1" max="10000" step="1" value={floorForm.seat_count} onChange={(e) => setFloorForm({ ...floorForm, seat_count: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"/>
              </div>
            </div>
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={floorForm.has_ac} onChange={(e) => setFloorForm({ ...floorForm, has_ac: e.target.checked })}/> AC</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={floorForm.has_wifi} onChange={(e) => setFloorForm({ ...floorForm, has_wifi: e.target.checked })}/> Wi-Fi</label>
            </div>
          </section>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" disabled={savingFloor} onClick={() => setShowFloorModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={savingFloor} className="rounded-lg bg-[#01526D] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {savingFloor ? "Creating..." : "Create Floor, Hall & Seats"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Add Seats Modal */}
      <Modal open={showSeatModal} onClose={() => setShowSeatModal(false)} title="Add Seats to Study Hall" maxWidth="max-w-md">
        <form onSubmit={createSeats} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Study Hall *</label>
            <select required value={seatForm.study_hall_id} onChange={(e) => setSeatForm({ ...seatForm, study_hall_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Hall...</option>
              {halls.map((h) => <option key={h.id} value={h.id}>{h.branches?.code} — {h.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Prefix</label>
              <input required value={seatForm.prefix} onChange={(e) => setSeatForm({ ...seatForm, prefix: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Start #</label>
              <input type="number" required min="1" value={seatForm.start_num} onChange={(e) => setSeatForm({ ...seatForm, start_num: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Count</label>
              <input type="number" required min="1" max="50" value={seatForm.count} onChange={(e) => setSeatForm({ ...seatForm, count: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Seat Type</label>
            <select value={seatForm.seat_type} onChange={(e) => setSeatForm({ ...seatForm, seat_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="regular">Regular</option>
              <option value="power_outlet">Power Outlet</option>
              <option value="cabin">Cabin</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowSeatModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Generate Seats</button>
          </div>
        </form>
      </Modal>
    </div>);
}
