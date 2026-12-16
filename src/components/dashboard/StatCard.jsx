"use client";

import React from "react";
import { ArrowUp } from "lucide-react";

export default function StatCard({ title, value, change, icon: Icon }) {
  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_26px_-6px_rgba(0,63,61,0.12)] dark:border-[#1E3534] dark:bg-[#112222]">
      {/* Subtle decorative teal wave in bottom-right corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 60"
        className="pointer-events-none absolute -bottom-1 -right-1 h-16 w-28 opacity-85 dark:opacity-15"
        preserveAspectRatio="none"
      >
        <path
          d="M15,60 C45,45 62,15 120,10 L120,60 Z"
          fill="#E5F4F2"
        />
        <path
          d="M45,60 C72,48 88,28 120,25 L120,60 Z"
          fill="#D3ECE8"
        />
      </svg>

      <div className="relative z-10 flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#E6F4F2] text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]">
          <Icon className="h-6 w-6" strokeWidth={2} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-0.5 text-[26px] font-bold leading-tight tracking-tight text-[#101828] dark:text-white">
            {value}
          </p>
          <div className="mt-1 flex items-center gap-1 text-[11px]">
            <span className="inline-flex items-center font-semibold text-emerald-600 dark:text-emerald-400">
              <ArrowUp className="mr-0.5 h-3 w-3" strokeWidth={2.5} />
              {change}
            </span>
            <span className="text-slate-400 dark:text-slate-500">from last month</span>
          </div>
        </div>
      </div>
    </div>
  );
}
