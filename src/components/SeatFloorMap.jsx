"use client";

import React from "react";
import { Armchair, Building2, Layers } from "lucide-react";

const SEAT_STYLES = {
  available: "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-700 hover:bg-emerald-700",
  occupied: "border-rose-600 bg-rose-600 text-white",
  booked: "border-amber-400 bg-amber-400 text-white",
  maintenance: "border-slate-400 bg-slate-400 text-white",
};

const LEGEND = [
  { label: "Available", color: "bg-emerald-600" },
  { label: "Occupied", color: "bg-rose-600" },
  { label: "Booked", color: "bg-amber-400" },
  { label: "Maintenance", color: "bg-slate-400" },
];

function getFloor(hall) {
  return hall.floors ?? hall.study_halls?.floors ?? null;
}

function getSeatNumber(seat) {
  const match = String(seat.seat_number ?? "").match(/(\d+)\s*$/);
  return match ? String(Number(match[1])) : String(seat.seat_number ?? "").slice(0, 3);
}

function groupByFloor(halls) {
  const groups = new Map();
  for (const hall of halls) {
    const floor = getFloor(hall);
    const branchCode = hall.branches?.code ?? "";
    const branchName = hall.branches?.name ?? "";
    const floorName = floor?.name ?? "Floor not assigned";
    const key = `${hall.branch_id ?? branchCode}:${hall.floor_id ?? floorName}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        branchCode,
        branchName,
        floorName,
        floorNumber: floor?.floor_number,
        halls: [],
      });
    }
    groups.get(key).halls.push(hall);
  }
  return [...groups.values()].sort((a, b) => {
    const branchOrder = a.branchCode.localeCompare(b.branchCode);
    if (branchOrder !== 0) return branchOrder;
    return Number(a.floorNumber ?? 0) - Number(b.floorNumber ?? 0) ||
      a.floorName.localeCompare(b.floorName);
  });
}

export function SeatAvailabilityLegend() {
  return (
    <div className="flex w-fit max-w-full flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-[#dce8e4] bg-white px-4 py-3 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
      <p className="text-xs font-semibold text-[#405e55]">Seat availability</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {LEGEND.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500">
            <span className={`h-2.5 w-2.5 rounded-sm ${item.color}`} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SeatFloorMap({
  halls,
  seats,
  getVisualState,
  onSeatSelect,
  selectedSeatId,
  unavailableDisabled = false,
  showLegend = true,
}) {
  const floors = groupByFloor(halls);

  return (
    <div className="space-y-4">
      {showLegend && <SeatAvailabilityLegend />}

      {floors.map((floor) => {
        const floorSeatCount = floor.halls.reduce(
          (total, hall) => total + seats.filter((seat) => seat.study_hall_id === hall.id).length,
          0
        );
        return (
          <section key={floor.key} className="overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.05)]">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8efec] bg-[#f7fbf9] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f4f2] text-[#005f5b]">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#102a43]">
                    {floor.floorNumber != null ? `Floor ${floor.floorNumber} · ` : ""}{floor.floorName}
                  </p>
                  {(floor.branchName || floor.branchCode) && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-500">
                      <Building2 className="h-3 w-3" /> {floor.branchName}{floor.branchName ? " · " : ""}{floor.branchCode}
                    </p>
                  )}
                </div>
              </div>
              <span className="rounded-full border border-[#dce8e4] bg-white px-2.5 py-1 text-[10px] font-medium text-[#526b65]">
                {floor.halls.length} {floor.halls.length === 1 ? "hall" : "halls"} · {floorSeatCount} seats
              </span>
            </header>

            <div className="grid gap-3 p-3">
              {floor.halls.map((hall) => {
                const hallSeats = seats
                  .filter((seat) => seat.study_hall_id === hall.id)
                  .sort((a, b) =>
                    String(a.seat_number).localeCompare(String(b.seat_number), undefined, { numeric: true })
                  );
                const rows = [];
                for (let index = 0; index < hallSeats.length; index += 8) {
                  rows.push(hallSeats.slice(index, index + 8));
                }

                return (
                  <article key={hall.id} className="min-w-0 rounded-xl border border-[#e5ede9] bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-semibold text-[#102a43]">{hall.name}</h3>
                        <div className="mt-1 space-y-0.5 text-[10px] text-slate-500">
                          <p>{hall.branches?.name ?? "Branch"}{hall.branches?.code ? ` · ${hall.branches.code}` : ""}</p>
                          <p>{getFloor(hall)?.name ?? "Floor not assigned"}{getFloor(hall)?.floor_number != null ? ` · Floor ${getFloor(hall).floor_number}` : ""}</p>
                          <p>
                            {hallSeats.length}{hall.total_capacity ? ` / ${hall.total_capacity}` : ""} seats
                            {hall.has_ac != null ? ` · ${hall.has_ac ? "AC" : "Non-AC"}` : ""}
                            {hall.has_wifi != null ? ` · ${hall.has_wifi ? "Wi-Fi" : "No Wi-Fi"}` : ""}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mx-auto mt-4 w-full max-w-[440px]">
                      <div className="mb-4 rounded-b-xl border border-[#dce8e4] bg-[#f7fbfb] px-3 py-1.5 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                        Front of hall
                      </div>
                      {hallSeats.length === 0 ? (
                        <p className="py-5 text-center text-[11px] text-slate-400">No seats configured in this hall.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {rows.map((row, rowIndex) => (
                            <div key={`${hall.id}-row-${rowIndex}`} className="flex items-center justify-center gap-1.5 sm:gap-2">
                              <span className="w-4 shrink-0 text-center text-[10px] font-semibold text-slate-400">
                                {String.fromCharCode(65 + (rowIndex % 26))}
                              </span>
                              <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                                {row.map((seat) => {
                                  const state = getVisualState(seat);
                                  const disabled = unavailableDisabled && state !== "available";
                                  return (
                                    <button
                                      key={seat.id}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() => onSeatSelect(seat, state, hall)}
                                      aria-label={`Seat ${seat.seat_number}, ${state}${seat.seat_type ? `, ${seat.seat_type.replaceAll("_", " ")}` : ""}`}
                                      title={`${seat.seat_number} · ${state}`}
                                      aria-pressed={selectedSeatId === seat.id}
                                      className={`relative flex h-7 w-8 items-center justify-center rounded-lg border text-[10px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b6b57] disabled:cursor-not-allowed sm:h-8 sm:w-9 sm:text-[11px] ${SEAT_STYLES[state] ?? SEAT_STYLES.available} ${selectedSeatId === seat.id ? "z-10 border-white ring-2 ring-[#0b6b57] ring-offset-2" : ""}`}
                                    >
                                      {getSeatNumber(seat)}
                                      {["occupied", "booked", "maintenance"].includes(state) && (
                                        <span
                                          aria-hidden="true"
                                          className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ring-1 ring-white ${
                                            state === "occupied" ? "bg-rose-900"
                                                : state === "booked" ? "bg-amber-800"
                                                  : "bg-slate-700"
                                          }`}
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              <span className="w-4 shrink-0 text-center text-[10px] font-semibold text-slate-400">
                                {String.fromCharCode(65 + (rowIndex % 26))}
                              </span>
                            </div>
                          ))}
                          <div className="flex items-center justify-center gap-1.5 pt-1 text-[9px] font-medium uppercase tracking-wide text-slate-400">
                            <Armchair className="h-3 w-3" />
                            Row labels · Select a seat for details
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
