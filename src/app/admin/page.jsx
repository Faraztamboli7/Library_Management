"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Users,
  BookCheck,
  Clock,
  Calendar,
  ChevronDown,
} from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import {
  LibraryActivityChart,
  MemberGrowthChart,
} from "@/components/dashboard/AnalyticsCharts";
import {
  RecentActivitiesCard,
  UpcomingDueDatesCard,
  QuickActionsCard,
} from "@/components/dashboard/BottomWidgets";
import QuickActionModal from "@/components/dashboard/QuickActionModal";

const DASHBOARD_DATA = {
  "This Month": {
    stats: [
      { title: "Total Books", value: "12,580", change: "+5%", icon: BookOpen },
      { title: "Total Members", value: "8,420", change: "+8%", icon: Users },
      { title: "Total Issued", value: "3,210", change: "+4%", icon: BookCheck },
      { title: "Pending Returns", value: "412", change: "+2%", icon: Clock },
    ],
    activity: [
      { month: "Sep", issued: 1420, returned: 1210 },
      { month: "Oct", issued: 1860, returned: 1580 },
      { month: "Nov", issued: 2240, returned: 1920 },
      { month: "Dec", issued: 2680, returned: 2310 },
    ],
    memberGrowth: [
      { month: "Sep", newMembers: 920, activeMembers: 1420 },
      { month: "Oct", newMembers: 1180, activeMembers: 1640 },
      { month: "Nov", newMembers: 1340, activeMembers: 1850 },
      { month: "Dec", newMembers: 1520, activeMembers: 2040 },
    ],
  },
  "This Week": {
    stats: [
      { title: "Total Books", value: "12,580", change: "+1.4%", icon: BookOpen },
      { title: "Total Members", value: "8,420", change: "+2.1%", icon: Users },
      { title: "Total Issued", value: "842", change: "+6%", icon: BookCheck },
      { title: "Pending Returns", value: "96", change: "+1%", icon: Clock },
    ],
    activity: [
      { month: "Sep", issued: 1280, returned: 1100 },
      { month: "Oct", issued: 1640, returned: 1490 },
      { month: "Nov", issued: 2050, returned: 1820 },
      { month: "Dec", issued: 2490, returned: 2150 },
    ],
    memberGrowth: [
      { month: "Sep", newMembers: 840, activeMembers: 1320 },
      { month: "Oct", newMembers: 1090, activeMembers: 1540 },
      { month: "Nov", newMembers: 1250, activeMembers: 1710 },
      { month: "Dec", newMembers: 1410, activeMembers: 1920 },
    ],
  },
  "This Year": {
    stats: [
      { title: "Total Books", value: "12,580", change: "+18%", icon: BookOpen },
      { title: "Total Members", value: "8,420", change: "+24%", icon: Users },
      { title: "Total Issued", value: "28,940", change: "+14%", icon: BookCheck },
      { title: "Pending Returns", value: "412", change: "+3%", icon: Clock },
    ],
    activity: [
      { month: "Sep", issued: 1650, returned: 1480 },
      { month: "Oct", issued: 2100, returned: 1840 },
      { month: "Nov", issued: 2480, returned: 2190 },
      { month: "Dec", issued: 2890, returned: 2540 },
    ],
    memberGrowth: [
      { month: "Sep", newMembers: 1120, activeMembers: 1680 },
      { month: "Oct", newMembers: 1380, activeMembers: 1890 },
      { month: "Nov", newMembers: 1590, activeMembers: 2140 },
      { month: "Dec", newMembers: 1820, activeMembers: 2380 },
    ],
  },
};

const INITIAL_ACTIVITIES = [
  {
    id: "act-1",
    title: "New book added – Clean Code",
    actor: "Library Owner",
    timestamp: "16 Dec 2026, 11:30 AM",
  },
  {
    id: "act-2",
    title: "Book returned – Data Structures",
    actor: "Staff",
    timestamp: "15 Dec 2026, 04:15 PM",
  },
  {
    id: "act-3",
    title: "Membership renewed – Rohit Deshmukh",
    actor: "Admin",
    timestamp: "15 Dec 2026, 09:45 AM",
  },
];

const UPCOMING_DUE_DATES = [
  {
    id: "due-1",
    day: "18",
    month: "Dec",
    bookTitle: "Effective Java",
    borrower: "Alex Kumar",
    status: "Due Soon",
  },
  {
    id: "due-2",
    day: "20",
    month: "Dec",
    bookTitle: "Clean Code",
    borrower: "Sneha Patil",
    status: "Due Soon",
  },
];

export default function AdminDashboardPage() {
  const [dateRange, setDateRange] = useState("This Month");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [activities, setActivities] = useState(INITIAL_ACTIVITIES);
  const [activeModal, setActiveModal] = useState(null);

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());
    } catch {
      return "Wednesday, 16 December 2026";
    }
  }, []);

  const currentDataset = DASHBOARD_DATA[dateRange] ?? DASHBOARD_DATA["This Month"];

  const handleQuickActionSubmit = (type, values) => {
    const labelMap = {
      "add-book": `New book added – ${values.fieldOne}`,
      "add-member": `New member registered – ${values.fieldOne}`,
      "issue-book": `Book issued – ${values.fieldOne} (${values.fieldTwo})`,
    };
    const newEntry = {
      id: `act-${Date.now()}`,
      title: labelMap[type] ?? values.fieldOne,
      actor: "Library Owner",
      timestamp: "Just now",
    };
    setActivities((prev) => [newEntry, ...prev.slice(0, 3)]);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Dashboard Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="mt-1 h-11 w-1.5 shrink-0 rounded-full bg-[#005F5B] dark:bg-[#A8DCD5]" />
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[#101828] dark:text-white sm:text-[28px]">
              Dashboard
            </h1>
            <p className="mt-0.5 text-[13.5px] text-slate-500 dark:text-slate-400">
              Welcome back! Here&apos;s what&apos;s happening in your library today.
            </p>
          </div>
        </div>

        {/* Right: Current Date + Date Range Filter Dropdown */}
        <div className="flex flex-col items-start gap-2.5 sm:items-end">
          <div className="flex items-center gap-2 text-[13px] font-medium text-[#101828] dark:text-slate-200">
            <Calendar className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
            <span>{formattedDate}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setRangeOpen((prev) => !prev)}
              className="inline-flex min-w-[148px] items-center justify-between gap-2 rounded-xl border border-[#E5EEEE] bg-white px-4 py-2 text-[13px] font-semibold text-[#101828] shadow-xs transition-colors hover:border-[#A8DCD5] dark:border-[#1E3534] dark:bg-[#112222] dark:text-white"
            >
              <span>{dateRange}</span>
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </button>

            {rangeOpen && (
              <div className="absolute right-0 top-11 z-30 w-40 overflow-hidden rounded-xl border border-[#E5EEEE] bg-white py-1 shadow-lg dark:border-[#1E3534] dark:bg-[#112222]">
                {["This Month", "This Week", "This Year"].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setDateRange(option);
                      setRangeOpen(false);
                    }}
                    className={`flex w-full items-center px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                      dateRange === option
                        ? "bg-[#E6F4F2] font-semibold text-[#005F5B] dark:bg-[#193736] dark:text-[#A8DCD5]"
                        : "text-[#101828] hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#182E2D]"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Statistics Cards Row */}
      <section aria-label="Library statistics" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {currentDataset.stats.map((stat) => (
          <StatCard
            key={stat.title}
            title={stat.title}
            value={stat.value}
            change={stat.change}
            icon={stat.icon}
          />
        ))}
      </section>

      {/* Analytics Section */}
      <section aria-label="Library analytics" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <LibraryActivityChart data={currentDataset.activity} />
        <MemberGrowthChart data={currentDataset.memberGrowth} />
      </section>

      {/* Bottom Dashboard Section */}
      <section aria-label="Recent activity and quick actions" className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <RecentActivitiesCard activities={activities} />
        <UpcomingDueDatesCard dueItems={UPCOMING_DUE_DATES} />
        <QuickActionsCard onAction={(id) => setActiveModal(id)} />
      </section>

      {/* Quick Action Modal */}
      <QuickActionModal
        actionType={activeModal}
        onClose={() => setActiveModal(null)}
        onSubmit={handleQuickActionSubmit}
      />
    </div>
  );
}
