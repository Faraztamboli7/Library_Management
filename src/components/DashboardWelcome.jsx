import React from "react";
import { BookOpen, Leaf } from "lucide-react";

export default function DashboardWelcome({ greeting = "Good morning,", title, subtitle, detail, actions }) {
  return (
    <section className="relative isolate flex min-h-[176px] items-center justify-between gap-6 overflow-hidden rounded-[26px] border border-white bg-white px-5 py-6 shadow-[0_8px_28px_rgba(14,51,43,0.055)] sm:px-8 sm:py-7">
      <div className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-[58%] bg-gradient-to-l from-[#E4F2EE] via-[#F2F8F6]/80 to-transparent" />
      <div className="min-w-0 max-w-2xl">
        <p className="text-sm font-medium text-slate-500">{greeting}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B3D32] sm:text-[30px]">{title}</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{subtitle}</p>
        {detail && <p className="mt-2 text-xs font-medium text-[#0F5144]">{detail}</p>}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div aria-hidden="true" className="relative hidden h-32 w-44 shrink-0 items-end justify-center sm:flex lg:mr-7">
        <div className="absolute bottom-0 right-0 h-20 w-32 rounded-t-full bg-[#DDEFE8]" />
        <div className="absolute bottom-0 right-5 h-14 w-24 rounded-t-full bg-[#CDE5DC]" />
        <div className="absolute bottom-2 right-12 flex h-[76px] w-[92px] items-center justify-center rounded-2xl border border-white bg-white/90 text-[#0B3D32] shadow-[0_8px_20px_rgba(11,61,50,0.10)]">
          <BookOpen className="h-11 w-11" strokeWidth={1.5} />
        </div>
        <Leaf className="absolute bottom-[70px] right-[2px] h-8 w-8 -rotate-12 text-[#4C9073]" strokeWidth={1.5} />
        <Leaf className="absolute bottom-[83px] right-[27px] h-6 w-6 rotate-12 text-[#77AE91]" strokeWidth={1.5} />
      </div>
    </section>
  );
}
