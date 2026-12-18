import React from "react";
import Link from "next/link";

const TONES = {
  teal: "bg-[#E6F4F2] text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]",
  mint: "bg-[#E6F4F2] text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]",
  blue: "bg-[#E6F4F2] text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]",
  amber: "bg-[#FBF2DF] text-[#A8751D] dark:bg-[#342A16] dark:text-amber-300",
  rose: "bg-[#FBE9E8] text-[#B8574D] dark:bg-[#341A18] dark:text-rose-300",
  violet: "bg-[#E6F4F2] text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]",
};

export default function DashboardKpiCard({ title, value, subtitle, icon: Icon, tone = "teal", valueClassName = "", valueWeightClassName = "font-bold", href }) {
  const content = (
    <>
      {/* Subtle decorative teal wave in bottom-right corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 60"
        className="pointer-events-none absolute -bottom-1 -right-1 h-16 w-28 opacity-85 dark:opacity-15"
        preserveAspectRatio="none"
      >
        <path d="M15,60 C45,45 62,15 120,10 L120,60 Z" fill="#E5F4F2" />
        <path d="M45,60 C72,48 88,28 120,25 L120,60 Z" fill="#D3ECE8" />
      </svg>

      <span
        className={`relative z-10 flex shrink-0 items-center justify-center rounded-full ${
          href ? "h-12 w-12" : "h-14 w-14"
        } ${
          TONES[tone] ?? TONES.teal
        }`}
      >
        <Icon className={href ? "h-5 w-5" : "h-6 w-6"} strokeWidth={2} />
      </span>

      <div className="relative z-10 min-w-0">
        <p className="truncate text-[13px] font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>
        <p className={`mt-0.5 ${valueClassName || "truncate text-[26px] leading-tight"} ${valueWeightClassName} tracking-tight text-[#101828] dark:text-white`}>
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 truncate text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            {subtitle}
          </p>
        )}
      </div>
    </>
  );

  const className = `dashboard-kpi-card relative flex min-w-0 items-center gap-4 overflow-hidden rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_26px_-6px_rgba(0,63,61,0.12)] dark:border-[#1E3534] dark:bg-[#112222] ${
    href ? "h-full min-h-[124px] !p-4 cursor-pointer hover:border-[#B7D8D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005F5B]" : ""
  }`;

  if (href) {
    return (
      <Link href={href} aria-label={`${title}: ${value}. Open ${title}`} className={className}>
        {content}
      </Link>
    );
  }

  return <article className={className}>{content}</article>;
}
