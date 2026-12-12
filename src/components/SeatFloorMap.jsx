"use client";

import React from "react";
import { Armchair, Building2, Layers } from "lucide-react";

const SEAT_STYLES = {
  available: "border-slate-200 bg-slate-100 text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800",
  occupied: "border-rose-200 bg-rose-100 text-rose-700",
  booked: "border-amber-200 bg-amber-100 text-amber-700",
  maintenance: "border-slate-200 bg-slate-200 text-slate-400",
};

const LEGEND = [
  { label: "Available", color: "bg-slate-200" },
  { label: "Occupied", color: "bg-rose-300" },
  { label: "Booked", color: "bg-amber-300" },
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
    const floorName = floor?.name ?? "Floor not assigned";
    const key = `${hall.branch_id ?? branchCode}:${hall.floor_id ?? floorName}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        branchCode,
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

export default function SeatFloorMap({
  halls,
  seats,
  getVisualState,
  onSeatSelect,
  unavailableDisabled = false,
}) {
  const floors = groupByFloor(halls);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
        <p className="text-xs font-semibold text-slate-600">Seat availability</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-500">
              <span className={`h-2.5 w-2.5 rounded-sm ${item.color}`} />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {floors.map((floor) => {
        const floorSeatCount = floor.halls.reduce(
          (total, hall) => total + seats.filter((seat) => seat.study_hall_id === hall.id).length,
          0
        );
        return (
          <section key={floor.key} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#f8fbfa] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e7f4f1] text-brand">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {floor.floorNumber != null ? `Floor ${floor.floorNumber} · ` : ""}{floor.floorName}
                  </p>
                  {floor.branchCode && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-slate-500">
                      <Building2 className="h-3 w-3" /> {floor.branchCode}
                    </p>
                  )}
                </div>
              </div>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-medium text-slate-500">
                {floor.halls.length} {floor.halls.length === 1 ? "hall" : "halls"} · {floorSeatCount} seats
              </span>
            </header>

            <div className="grid gap-3 p-3 sm:p-4 xl:grid-cols-2">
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
                  <article key={hall.id} className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-semibold text-slate-800">{hall.name}</h3>
                        <p className="mt-0.5 text-[10px] text-slate-500">
                          {hall.has_ac != null ? `${hall.has_ac ? "AC" : "Non-AC"} · ` : ""}
                          {hall.has_wifi != null ? `${hall.has_wifi ? "Wi-Fi" : "No Wi-Fi"} · ` : ""}
                          {hallSeats.length}{hall.total_capacity ? ` / ${hall.total_capacity}` : ""} seats
                        </p>
                      </div>
                    </div>

                    <div className="mx-auto mt-4 w-full max-w-[440px]">
                      <div className="mb-4 rounded-b-xl border border-slate-200 bg-[#f6faf9] px-3 py-1.5 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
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
                                      onClick={() => onSeatSelect(seat, state)}
                                      aria-label={`Seat ${seat.seat_number}, ${state}${seat.seat_type ? `, ${seat.seat_type.replaceAll("_", " ")}` : ""}`}
                                      title={`${seat.seat_number} · ${state}`}
                                      className={`flex h-8 w-9 items-center justify-center rounded-md border text-[10px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed sm:h-9 sm:w-10 sm:text-[11px] ${SEAT_STYLES[state] ?? SEAT_STYLES.available}`}
                                    >
                                      {getSeatNumber(seat)}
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
