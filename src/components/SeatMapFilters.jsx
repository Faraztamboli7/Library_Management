"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { PillSelect } from "@/components/ui";

export default function SeatMapFilters({
  branches = [],
  branchFilter = "all",
  onBranchChange,
  branchLabel,
  halls = [],
  hallFilter = "all",
  onHallChange,
  onRefresh,
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1 space-y-4">
        {branches.length > 0 ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Branch</p>
            <PillSelect value={branchFilter} onChange={onBranchChange} aria-label="branch filter">
              <option value="all">All Branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{branch.code} — {branch.name}</option>
              ))}
            </PillSelect>
          </div>
        ) : branchLabel ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Branch</p>
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#01526D] bg-[#E0F2FE] px-3 py-1.5 text-xs font-semibold text-[#01526D]">
              {branchLabel}
            </span>
          </div>
        ) : null}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Study Hall</p>
          <PillSelect value={hallFilter} onChange={onHallChange} aria-label="study hall filter">
            <option value="all">All Study Halls</option>
            {halls.map((hall) => (
              <option key={hall.id} value={hall.id}>
                {hall.branches?.code ? `${hall.branches.code} — ` : ""}{hall.name}
              </option>
            ))}
          </PillSelect>
        </div>
      </div>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh study halls and seats"
          title="Refresh"
          className="self-start rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 hover:text-[#01526D]"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
