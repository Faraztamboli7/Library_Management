"use client";

import React from "react";
import Link from "next/link";
import { BarChart2, Users, ArrowRight } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

const formatK = (val) => {
  if (val === 0) return "0";
  if (val >= 1000) return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
  return String(val);
};

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E5EEEE] bg-white px-3.5 py-2.5 shadow-lg dark:border-[#1E3534] dark:bg-[#112222]">
      <p className="mb-1.5 text-xs font-semibold text-[#101828] dark:text-white">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-[#101828] dark:text-white">
              {Number(entry.value).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LibraryActivityChart({ data }) {
  return (
    <div className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BarChart2 className="h-5 w-5 text-[#005F5B] dark:text-[#A8DCD5]" strokeWidth={2.1} />
          <h2 className="text-[16px] font-bold tracking-tight text-[#101828] dark:text-white">
            Library Activity Overview
          </h2>
        </div>
        <Link
          href="/admin/reports"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] transition-colors hover:text-[#004A47] dark:text-[#A8DCD5]"
        >
          View Details
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Centered Legend */}
      <div className="mt-4 mb-3 flex items-center justify-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#005F5B]" />
          <span>Books Issued</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#A8DCD5]" />
          <span>Books Returned</span>
        </div>
      </div>

      <div className="h-[230px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="issuedAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#005F5B" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#005F5B" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#EDF4F4" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 12, fill: "#64748B" }}
              axisLine={{ stroke: "#E5EEEE" }}
              tickLine={false}
              dy={6}
            />
            <YAxis
              tickFormatter={formatK}
              tick={{ fontSize: 12, fill: "#64748B" }}
              axisLine={{ stroke: "#E5EEEE" }}
              tickLine={false}
              domain={[0, 3000]}
              ticks={[0, 1000, 2000, 3000]}
            />
            <Tooltip content={<ChartTooltip />} />
            <Area
              type="monotone"
              dataKey="issued"
              name="Books Issued"
              stroke="#005F5B"
              strokeWidth={2.5}
              fill="url(#issuedAreaGrad)"
              dot={{ r: 4, fill: "#005F5B", strokeWidth: 0 }}
              activeDot={{ r: 6, fill: "#005F5B", stroke: "#FFFFFF", strokeWidth: 2 }}
            />
            <Area
              type="monotone"
              dataKey="returned"
              name="Books Returned"
              stroke="#A8DCD5"
              strokeWidth={2.5}
              fill="transparent"
              dot={{ r: 4, fill: "#A8DCD5", strokeWidth: 0 }}
              activeDot={{ r: 6, fill: "#A8DCD5", stroke: "#FFFFFF", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function MemberGrowthChart({ data }) {
  return (
    <div className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#005F5B] dark:text-[#A8DCD5]" strokeWidth={2.1} />
          <h2 className="text-[16px] font-bold tracking-tight text-[#101828] dark:text-white">
            Member Growth
          </h2>
        </div>
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] transition-colors hover:text-[#004A47] dark:text-[#A8DCD5]"
        >
          View Details
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Centered Legend */}
      <div className="mt-4 mb-3 flex items-center justify-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#003F3D]" />
          <span>New Members</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#A8DCD5]" />
          <span>Active Members</span>
        </div>
      </div>

      <div className="h-[230px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={8} barSize={26} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#EDF4F4" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 12, fill: "#64748B" }}
              axisLine={{ stroke: "#E5EEEE" }}
              tickLine={false}
              dy={6}
            />
            <YAxis
              tickFormatter={formatK}
              tick={{ fontSize: 12, fill: "#64748B" }}
              axisLine={{ stroke: "#E5EEEE" }}
              tickLine={false}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(168, 220, 213, 0.14)" }} />
            <Bar
              dataKey="newMembers"
              name="New Members"
              fill="#003F3D"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="activeMembers"
              name="Active Members"
              fill="#A8DCD5"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
