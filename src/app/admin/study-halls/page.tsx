"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Armchair, Layers, Building2, Wrench, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, EmptyState } from "@/components/ui";

export default function StudyHallsPage() {
  const [branches, setBranches] = useState<any[]>([]);
  const [floors, setFloors] = useState<any[]>([]);
  const [halls, setHalls] = useState<any[]>([]);
  const [seats, setSeats] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [branchFilter, setBranchFilter] = useState("all");
  const [hallFilter, setHallFilter] = useState("all");

  const [selectedSeat, setSelectedSeat] = useState<any | null>(null);
  const [showFloorModal, setShowFloorModal] = useState(false);
  const [showHallModal, setShowHallModal] = useState(false);
  const [showSeatModal, setShowSeatModal] = useState(false);

  const [floorForm, setFloorForm] = useState({ branch_id: "", floor_number: "1", name: "" });
  const [hallForm, setHallForm] = useState({ branch_id: "", floor_id: "", name: "", total_capacity: "40", has_ac: true, has_wifi: true });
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
      setHallForm((h) => ({ ...h, branch_id: brList[0].id }));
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

  const getSeatVisualState = (seat: any) => {
    if (seat.current_status === "maintenance") return "maintenance";
    if (seat.current_status === "occupied") return "occupied";
    const activeAlloc = allocations.find((a) => a.seat_id === seat.id);
    if (seat.current_status === "reserved" || activeAlloc) return "booked";
    return "available";
  };

  const seatStyles: Record<string, string> = {
    available: "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    occupied: "border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200",
    booked: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
    maintenance: "border-slate-300 bg-slate-200 text-slate-600 hover:bg-slate-300",
  };

  const createFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("floors").insert({
      branch_id: floorForm.branch_id,
      floor_number: Number(floorForm.floor_number),
      name: floorForm.name,
    });
    setShowFloorModal(false);
    loadData();
  };

  const createHall = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const { data } = await supabase
      .from("study_halls")
      .insert({
        branch_id: hallForm.branch_id,
        floor_id: hallForm.floor_id,
        name: hallForm.name,
        total_capacity: Number(hallForm.total_capacity),
        has_ac: hallForm.has_ac,
        has_wifi: hallForm.has_wifi,
      })
      .select()
      .single();
    if (data) {
      await logAudit({ branchId: hallForm.branch_id, action: "INSERT", tableName: "study_halls", recordId: data.id });
    }
    setShowHallModal(false);
    loadData();
  };

  const createSeats = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const hall = halls.find((h) => h.id === seatForm.study_hall_id);
    if (!hall) return;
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

  const toggleMaintenance = async (seat: any) => {
    const supabase = createClient();
    const nextStatus = seat.current_status === "maintenance" ? "available" : "maintenance";
    await supabase.from("seats").update({ current_status: nextStatus }).eq("id", seat.id);
    setSelectedSeat(null);
    loadData();
  };

  const filteredHalls = halls.filter((h) => (branchFilter === "all" || h.branch_id === branchFilter) && (hallFilter === "all" || h.id === hallFilter));

  const selectedAlloc = selectedSeat ? allocations.find((a) => a.seat_id === selectedSeat.id) : null;
  const selectedCheckIn = selectedSeat ? attendance.find((a) => a.seat_id === selectedSeat.id) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Study Hall & Visual Seat Matrix"
        description="Real-time multi-branch seat occupancy monitoring with automatic check-in/check-out status updates"
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowFloorModal(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Layers className="h-3.5 w-3.5" /> Add Floor
            </button>
            <button onClick={() => setShowHallModal(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Building2 className="h-3.5 w-3.5" /> Add Study Hall
            </button>
            <button onClick={() => setShowSeatModal(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-3.5 w-3.5" /> Add Seats
            </button>
          </div>
        }
      />

      {/* Legend & Filters */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-500" /> Available</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-rose-500" /> Occupied (Checked-In)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-400" /> Booked / Allocated</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-400" /> Maintenance</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setHallFilter("all"); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
            <option value="all">All Branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
          </select>
          <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">
            <option value="all">All Study Halls</option>
            {halls.filter((h) => branchFilter === "all" || h.branch_id === branchFilter).map((h) => (
              <option key={h.id} value={h.id}>{h.branches?.code} — {h.name}</option>
            ))}
          </select>
          <button onClick={loadData} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50" title="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : filteredHalls.length === 0 ? (
        <EmptyState title="No study halls found" description="Create a floor and study hall to configure seats." />
      ) : (
        <div className="space-y-6">
          {filteredHalls.map((hall) => {
            const hallSeats = seats.filter((s) => s.study_hall_id === hall.id);
            return (
              <div key={hall.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-xs font-semibold uppercase text-blue-600">{hall.branches?.code} · {hall.floors?.name}</span>
                    <h2 className="text-base font-bold text-slate-900">{hall.name}</h2>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>Capacity: <strong>{hall.total_capacity}</strong></span>
                    <span>Configured: <strong>{hallSeats.length}</strong></span>
                    <span>{hall.has_ac ? "AC" : "Non-AC"} · {hall.has_wifi ? "Wi-Fi" : "No Wi-Fi"}</span>
                  </div>
                </div>

                {hallSeats.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">No seats configured in this hall yet.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                    {hallSeats.map((seat) => {
                      const visual = getSeatVisualState(seat);
                      return (
                        <button
                          key={seat.id}
                          onClick={() => setSelectedSeat({ ...seat, visualState: visual })}
                          className={`flex flex-col items-center justify-center rounded-xl border-2 p-3 text-center transition-all ${seatStyles[visual]}`}
                        >
                          <Armchair className="h-5 w-5" />
                          <span className="mt-1 text-xs font-bold">{seat.seat_number}</span>
                          <span className="text-[10px] capitalize opacity-75">{seat.seat_type.replace("_", " ")}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Seat Inspector Modal */}
      <Modal open={!!selectedSeat} onClose={() => setSelectedSeat(null)} title={selectedSeat ? `Seat ${selectedSeat.seat_number}` : "Seat Details"} maxWidth="max-w-md">
        {selectedSeat && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3">
              <div><span className="text-slate-500">Branch:</span> <strong className="block">{selectedSeat.branches?.name}</strong></div>
              <div><span className="text-slate-500">Floor:</span> <strong className="block">{selectedSeat.study_halls?.floors?.name}</strong></div>
              <div><span className="text-slate-500">Study Hall:</span> <strong className="block">{selectedSeat.study_halls?.name}</strong></div>
              <div><span className="text-slate-500">Status:</span> <div className="mt-0.5"><StatusBadge status={selectedSeat.visualState} /></div></div>
            </div>

            {selectedAlloc ? (
              <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Allocated Student Details</p>
                <p>Student: <strong>{selectedAlloc.students?.users?.full_name}</strong> ({selectedAlloc.students?.enrollment_no})</p>
                <p>Booking Type: <strong className="capitalize">{selectedAlloc.allocation_type.replace("_", " ")}</strong></p>
                <p>Allocation Window: <strong>{selectedAlloc.start_date} → {selectedAlloc.end_date}</strong></p>
                <p>Membership Validity: <strong>{selectedAlloc.students?.memberships?.[0]?.end_date ?? "Check Membership"}</strong></p>
                {selectedCheckIn && (
                  <p className="text-emerald-700">Checked-In At: <strong>{new Date(selectedCheckIn.check_in_at).toLocaleTimeString()}</strong></p>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-slate-500">
                No active student allocation on this seat.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => toggleMaintenance(selectedSeat)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Wrench className="h-3.5 w-3.5" />
                {selectedSeat.current_status === "maintenance" ? "Mark Available" : "Mark Maintenance"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Floor Modal */}
      <Modal open={showFloorModal} onClose={() => setShowFloorModal(false)} title="Add Floor" maxWidth="max-w-sm">
        <form onSubmit={createFloor} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Branch *</label>
            <select required value={floorForm.branch_id} onChange={(e) => setFloorForm({ ...floorForm, branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Floor Number *</label>
              <input type="number" required value={floorForm.floor_number} onChange={(e) => setFloorForm({ ...floorForm, floor_number: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Floor Name *</label>
              <input required placeholder="e.g. 1st Floor" value={floorForm.name} onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowFloorModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Save Floor</button>
          </div>
        </form>
      </Modal>

      {/* Add Study Hall Modal */}
      <Modal open={showHallModal} onClose={() => setShowHallModal(false)} title="Add Study Hall" maxWidth="max-w-md">
        <form onSubmit={createHall} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Branch *</label>
              <select required value={hallForm.branch_id} onChange={(e) => setHallForm({ ...hallForm, branch_id: e.target.value, floor_id: "" })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Floor *</label>
              <select required value={hallForm.floor_id} onChange={(e) => setHallForm({ ...hallForm, floor_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="">Select Floor...</option>
                {floors.filter((f) => f.branch_id === hallForm.branch_id).map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Hall Name *</label>
              <input required placeholder="e.g. MPSC Silent Hall B" value={hallForm.name} onChange={(e) => setHallForm({ ...hallForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Capacity *</label>
              <input type="number" required min="1" value={hallForm.total_capacity} onChange={(e) => setHallForm({ ...hallForm, total_capacity: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div className="flex gap-4 text-xs">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={hallForm.has_ac} onChange={(e) => setHallForm({ ...hallForm, has_ac: e.target.checked })} /> AC</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={hallForm.has_wifi} onChange={(e) => setHallForm({ ...hallForm, has_wifi: e.target.checked })} /> Wi-Fi</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowHallModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Create Hall</button>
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
              <input required value={seatForm.prefix} onChange={(e) => setSeatForm({ ...seatForm, prefix: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Start #</label>
              <input type="number" required min="1" value={seatForm.start_num} onChange={(e) => setSeatForm({ ...seatForm, start_num: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Count</label>
              <input type="number" required min="1" max="50" value={seatForm.count} onChange={(e) => setSeatForm({ ...seatForm, count: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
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
    </div>
  );
}
