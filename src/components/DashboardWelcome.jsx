import React from "react";
import { Calendar } from "lucide-react";

export default function DashboardWelcome({
  title,
  detail,
  detailVariant,
  actions,
}) {
  const formattedDate = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3.5">
        <div className="mt-1 h-11 w-1.5 shrink-0 rounded-full bg-[#005F5B] dark:bg-[#A8DCD5]" />
        <div className="min-w-0">
          <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[#101828] dark:text-white sm:text-[28px]">
            {title}
          </h2>
          {detail && (
            detailVariant === "pill" ? (
              <span className="mt-2 inline-flex rounded-full border border-[#CDE8E5] bg-[#EAF7F5] px-3 py-1 text-xs font-semibold text-[#005F5B] dark:border-[#315E5B] dark:bg-[#183B39] dark:text-[#A8DCD5]">
                {detail}
              </span>
            ) : (
              <p className="mt-1 text-xs font-medium text-[#005F5B] dark:text-[#A8DCD5]">
                {detail}
              </p>
            )
          )}
        </div>
      </div>

      <div className="flex flex-col items-start gap-2.5 sm:items-end">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[#101828] dark:text-slate-200">
          <Calendar className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
          <span>{formattedDate}</span>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </section>
  );
}
