import React from "react";

const TONES = {
  teal: "bg-[#E4F2EE] text-[#0F5144]",
  mint: "bg-[#E9F5EF] text-[#287A5D]",
  blue: "bg-[#EAF1FA] text-[#416A9D]",
  amber: "bg-[#FBF2DF] text-[#A8751D]",
  rose: "bg-[#FBE9E8] text-[#B8574D]",
  violet: "bg-[#F0ECF8] text-[#705B9B]",
};

export default function DashboardKpiCard({ title, value, subtitle, icon: Icon, tone = "teal" }) {
  return (
    <article className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${TONES[tone] ?? TONES.teal}`}>
        <Icon className="h-[21px] w-[21px]" strokeWidth={1.9} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{title}</p>
        <p className="mt-1 truncate text-[22px] font-bold leading-tight tracking-tight text-slate-900">{value}</p>
        {subtitle && <p className="mt-1 truncate text-[11px] text-slate-500">{subtitle}</p>}
      </div>
    </article>
  );
}
