"use client";

import React from "react";
import Link from "next/link";
import {
  History,
  Calendar,
  Zap,
  ArrowRight,
  BookOpen,
  UserPlus,
  BookCheck,
  BarChart3,
} from "lucide-react";

export function RecentActivitiesCard({ activities }) {
  return (
    <div className="flex h-full flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <History className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" strokeWidth={2.1} />
          <h2 className="text-[15.5px] font-bold tracking-tight text-[#101828] dark:text-white">
            Recent Activities
          </h2>
        </div>
        <Link
          href="/admin/settings"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] transition-colors hover:text-[#004A47] dark:text-[#A8DCD5]"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="relative flex-1 space-y-4 pl-5">
        {/* Vertical timeline rail */}
        <div
          aria-hidden="true"
          className="absolute bottom-3 left-[6.5px] top-2 w-[1.5px] bg-[#DCECEA] dark:bg-[#223F3E]"
        />

        {activities.map((item) => (
          <div key={item.id} className="relative">
            <span
              aria-hidden="true"
              className="absolute -left-[18px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#005F5B] ring-4 ring-white dark:bg-[#A8DCD5] dark:ring-[#112222]"
            />
            <p className="text-[13px] font-semibold text-[#101828] dark:text-white">
              {item.title}
            </p>
            <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
              by {item.actor} &bull; {item.timestamp}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UpcomingDueDatesCard({ dueItems }) {
  return (
    <div className="flex h-full flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" strokeWidth={2.1} />
          <h2 className="text-[15.5px] font-bold tracking-tight text-[#101828] dark:text-white">
            Upcoming Due Dates
          </h2>
        </div>
        <Link
          href="/admin/books"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] transition-colors hover:text-[#004A47] dark:text-[#A8DCD5]"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex flex-1 flex-col justify-center space-y-3.5">
        {dueItems.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#F6FBFB] dark:hover:bg-[#162C2B]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#E8F5F3] text-[#005F5B] dark:bg-[#193736] dark:text-[#A8DCD5]">
                <span className="text-[15px] font-bold leading-none">{item.day}</span>
                <span className="mt-1 text-[11px] font-medium leading-none">
                  {item.month}
                </span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[#101828] dark:text-white">
                  {item.bookTitle}
                </p>
                <p className="mt-0.5 truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                  {item.borrower}
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-[#E6F4F2] px-3 py-1 text-[11px] font-semibold text-[#005F5B] dark:bg-[#193736] dark:text-[#A8DCD5]">
              {item.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function QuickActionsCard({ onAction }) {
  const actions = [
    {
      id: "add-book",
      label: "Add Book",
      icon: BookOpen,
    },
    {
      id: "add-member",
      label: "Add Member",
      icon: UserPlus,
    },
    {
      id: "issue-book",
      label: "Issue Book",
      icon: BookCheck,
    },
    {
      id: "view-reports",
      label: "View Reports",
      icon: BarChart3,
      href: "/admin/reports",
    },
  ];

  return (
    <div className="flex h-full flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        <Zap className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" strokeWidth={2.1} />
        <h2 className="text-[15.5px] font-bold tracking-tight text-[#101828] dark:text-white">
          Quick Actions
        </h2>
      </div>

      <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        {actions.map((action) => {
          const Icon = action.icon;
          const tileClasses =
            "group flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-[#F0F8F7] px-2.5 py-5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E1F2EF] dark:bg-[#162C2B] dark:hover:bg-[#1E3B39]";

          if (action.href) {
            return (
              <Link key={action.id} href={action.href} className={tileClasses}>
                <Icon
                  className="h-6 w-6 text-[#005F5B] transition-transform duration-200 group-hover:scale-110 dark:text-[#A8DCD5]"
                  strokeWidth={2}
                />
                <span className="text-[12px] font-semibold text-[#101828] dark:text-slate-100">
                  {action.label}
                </span>
              </Link>
            );
          }

          return (
            <button
              key={action.id}
              type="button"
              onClick={() => onAction?.(action.id)}
              className={tileClasses}
            >
              <Icon
                className="h-6 w-6 text-[#005F5B] transition-transform duration-200 group-hover:scale-110 dark:text-[#A8DCD5]"
                strokeWidth={2}
              />
              <span className="text-[12px] font-semibold text-[#101828] dark:text-slate-100">
                {action.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
