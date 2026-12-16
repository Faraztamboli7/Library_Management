"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  GraduationCap,
  Users,
  BookOpen,
  Armchair,
  BarChart3,
  BarChart2,
  MapPin,
  History,
  Calendar,
  Zap,
  ArrowRight,
  UserPlus,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { LoadingState, PillSelect } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
import DashboardWelcome from "@/components/DashboardWelcome";

const MONTHS = [
  { key: 8, label: "Sep" },
  { key: 9, label: "Oct" },
  { key: 10, label: "Nov" },
  { key: 11, label: "Dec" },
];

export default function AdminDashboardPage() {
  const [preset, setPreset] = useState("monthly");
  const [activeRange, setActiveRange] = useState({ preset: "monthly" });
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [dateRangeError, setDateRangeError] = useState("");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalBranches: 0,
    activeBranches: 0,
    totalStudents: 0,
    activeStudents: 0,
    totalStaff: 0,
    activeStaff: 0,
    totalBooks: 0,
    availableBooks: 0,
  });
  const [overviewData, setOverviewData] = useState([]);
  const [branchChartData, setBranchChartData] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);

  const getDateRange = useCallback(() => {
    const now = new Date();
    if (activeRange.preset === "all") {
      return { start: null, end: null };
    }
    let start;
    let end = new Date(now);
    if (activeRange.preset === "today") {
      start = new Date(now);
    } else if (activeRange.preset === "weekly") {
      start = new Date(now);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    } else if (activeRange.preset === "monthly") {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else {
      start = new Date(`${activeRange.start}T00:00:00`);
      end = new Date(`${activeRange.end}T00:00:00`);
    }
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    return { start: start.toISOString(), end: end.toISOString() };
  }, [activeRange]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { start, end } = getDateRange();

    const [
      branchesRes,
      studentsRes,
      staffRes,
      copiesRes,
      circRes,
      auditRes,
      notifRes,
    ] = await Promise.all([
      supabase.from("branches").select("id, code, name, is_active").is("deleted_at", null),
      supabase.from("students").select("id, branch_id, status, created_at").is("deleted_at", null),
      supabase.from("staff").select("id, employment_status").is("deleted_at", null),
      supabase.from("book_copies").select("id, branch_id, availability_status").is("deleted_at", null),
      start && end
        ? supabase.from("book_circulations").select("id, issued_at").gte("issued_at", start).lte("issued_at", end)
        : supabase.from("book_circulations").select("id, issued_at"),
      supabase
        .from("audit_logs")
        .select("id, action, table_name, created_at, branches(code), users(full_name)")
        .order("created_at", { ascending: false })
        .limit(4),
      supabase
        .from("notifications")
        .select("id, title, message, notification_type, published_at")
        .order("published_at", { ascending: false })
        .limit(4),
    ]);

    const branches = branchesRes.data ?? [];
    const students = studentsRes.data ?? [];
    const staff = staffRes.data ?? [];
    const copies = copiesRes.data ?? [];
    const circulations = circRes.data ?? [];

    setStats({
      totalBranches: branches.length,
      activeBranches: branches.filter((b) => b.is_active !== false).length,
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.status === "approved").length,
      totalStaff: staff.length,
      activeStaff: staff.filter((s) => s.employment_status === "active").length,
      totalBooks: copies.length,
      availableBooks: copies.filter((c) => c.availability_status === "available").length,
    });

    const monthlySeries = MONTHS.map(({ key, label }) => ({
      month: label,
      issued: circulations.filter((c) => {
        if (!c.issued_at) return false;
        return new Date(c.issued_at).getMonth() === key;
      }).length,
      newMembers: students.filter((s) => {
        if (!s.created_at) return false;
        return new Date(s.created_at).getMonth() === key;
      }).length,
    }));
    setOverviewData(monthlySeries);

    const branchSeries = branches.map((b) => ({
      name: b.name || b.code,
      students: students.filter((s) => s.branch_id === b.id && s.status === "approved").length,
      books: copies.filter((c) => c.branch_id === b.id).length,
    }));
    setBranchChartData(branchSeries);

    setRecentActivities(auditRes.data ?? []);
    setUpcomingEvents(notifRes.data ?? []);
    setLoading(false);
  }, [getDateRange]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handlePresetChange = (nextPreset) => {
    setPreset(nextPreset);
    setDateRangeError("");
    if (nextPreset !== "custom") setActiveRange({ preset: nextPreset });
  };

  const applyCustomRange = () => {
    if (!customStart || !customEnd) {
      setDateRangeError("Select both a start date and an end date.");
      return;
    }
    if (customEnd < customStart) {
      setDateRangeError("End date cannot be earlier than start date.");
      return;
    }
    setDateRangeError("");
    setActiveRange({ preset: "custom", start: customStart, end: customEnd });
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      <DashboardWelcome
        title="Dashboard"
        subtitle="Welcome back! Here's what's happening in your library today."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <PillSelect
              id="dashboard-date-range"
              value={preset}
              onChange={(event) => handlePresetChange(event.target.value)}
              className="rounded-xl border border-[#E5EEEE] bg-white px-3.5 py-2 text-xs font-semibold text-[#101828] shadow-xs outline-none focus:border-[#005F5B] dark:border-[#1E3534] dark:bg-[#112222] dark:text-white"
            >
              <option value="today">Today</option>
              <option value="weekly">This Week</option>
              <option value="monthly">This Month</option>
              <option value="all">All Time</option>
              <option value="custom">Custom Range</option>
            </PillSelect>
            {preset === "custom" && (
              <>
                <input
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={(event) => setCustomStart(event.target.value)}
                  className="rounded-xl border border-[#E5EEEE] bg-white px-2.5 py-2 text-xs text-[#101828] dark:border-[#1E3534] dark:bg-[#112222] dark:text-white"
                />
                <input
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  onChange={(event) => setCustomEnd(event.target.value)}
                  className="rounded-xl border border-[#E5EEEE] bg-white px-2.5 py-2 text-xs text-[#101828] dark:border-[#1E3534] dark:bg-[#112222] dark:text-white"
                />
                <button
                  type="button"
                  onClick={applyCustomRange}
                  className="rounded-xl bg-[#005F5B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#004A47]"
                >
                  Apply
                </button>
              </>
            )}
          </div>
        }
      />

      {dateRangeError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700"
        >
          {dateRangeError}
        </p>
      )}

      {loading ? (
        <LoadingState label="Loading live metrics from Supabase..." />
      ) : (
        <>
          {/* 4 Statistics Cards */}
          <section
            aria-label="Library statistics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <DashboardKpiCard
              title="Total Books"
              value={stats.totalBooks.toLocaleString("en-IN")}
              subtitle={`↑ ${stats.availableBooks} available copies`}
              icon={BookOpen}
              tone="teal"
            />
            <DashboardKpiCard
              title="Total Students"
              value={stats.totalStudents.toLocaleString("en-IN")}
              subtitle={`↑ ${stats.activeStudents} active students`}
              icon={GraduationCap}
              tone="mint"
            />
            <DashboardKpiCard
              title="Total Branches"
              value={stats.totalBranches.toLocaleString("en-IN")}
              subtitle={`↑ ${stats.activeBranches} active branches`}
              icon={Building2}
              tone="blue"
            />
            <DashboardKpiCard
              title="Total Staff"
              value={stats.totalStaff.toLocaleString("en-IN")}
              subtitle={`↑ ${stats.activeStaff} active staff`}
              icon={Users}
              tone="violet"
            />
          </section>

          {/* 2 Analytics Cards Side by Side */}
          <section
            aria-label="Library analytics"
            className="grid grid-cols-1 gap-5 lg:grid-cols-2"
          >
            {/* Left Card: Library Overview */}
            <article className="min-w-0 rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BarChart2 className="h-5 w-5 text-[#005F5B] dark:text-[#A8DCD5]" />
                  <h2 className="text-[16px] font-bold tracking-tight text-[#101828] dark:text-white">
                    Library Overview
                  </h2>
                </div>
                <Link
                  href="/admin/reports"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                >
                  View Details <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-3 mb-3 flex items-center justify-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#005F5B]" />
                  <span>Books Issued</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#A8DCD5]" />
                  <span>New Members</span>
                </div>
              </div>

              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overviewData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="overviewIssuedGrad" x1="0" y1="0" x2="0" y2="1">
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
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#64748B" }}
                      axisLine={{ stroke: "#E5EEEE" }}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid #E5EEEE",
                        boxShadow: "0 8px 24px rgba(0,63,61,0.08)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="issued"
                      name="Books Issued"
                      stroke="#005F5B"
                      strokeWidth={2.5}
                      fill="url(#overviewIssuedGrad)"
                      dot={{ r: 4, fill: "#005F5B" }}
                      activeDot={{ r: 6 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="newMembers"
                      name="New Members"
                      stroke="#A8DCD5"
                      strokeWidth={2.5}
                      fill="transparent"
                      dot={{ r: 4, fill: "#A8DCD5" }}
                      activeDot={{ r: 6 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* Right Card: Branch Performance */}
            <article className="min-w-0 rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-5 w-5 text-[#005F5B] dark:text-[#A8DCD5]" />
                  <h2 className="text-[16px] font-bold tracking-tight text-[#101828] dark:text-white">
                    Branch Performance
                  </h2>
                </div>
                <Link
                  href="/admin/branches"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                >
                  View Details <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-3 mb-3 flex items-center justify-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#003F3D]" />
                  <span>Students</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#A8DCD5]" />
                  <span>Books</span>
                </div>
              </div>

              <div className="h-[220px] w-full">
                {branchChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No branch data available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={branchChartData}
                      barGap={8}
                      barSize={26}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EDF4F4" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={{ stroke: "#E5EEEE" }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: "#64748B" }}
                        axisLine={{ stroke: "#E5EEEE" }}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #E5EEEE",
                        }}
                      />
                      <Bar
                        dataKey="students"
                        name="Students"
                        fill="#003F3D"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="books"
                        name="Books"
                        fill="#A8DCD5"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </article>
          </section>

          {/* Bottom Section: Recent Activities, Upcoming Events, Quick Actions */}
          <section
            aria-label="Activity, events, and quick actions"
            className="grid grid-cols-1 gap-5 lg:grid-cols-3"
          >
            {/* Card 1: Recent Activities */}
            <article className="flex min-w-0 flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <History className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" />
                  <h2 className="text-[15.5px] font-bold text-[#101828] dark:text-white">
                    Recent Activities
                  </h2>
                </div>
                <Link
                  href="/admin/settings"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="relative flex-1 space-y-4 pl-5">
                {recentActivities.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No recent activity recorded yet.
                  </p>
                ) : (
                  <>
                    <div
                      aria-hidden="true"
                      className="absolute bottom-3 left-[6.5px] top-2 w-[1.5px] bg-[#DCECEA] dark:bg-[#223F3E]"
                    />
                    {recentActivities.slice(0, 3).map((activity) => (
                      <div key={activity.id} className="relative">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[18px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#005F5B] ring-4 ring-white dark:bg-[#A8DCD5] dark:ring-[#112222]"
                        />
                        <p className="truncate text-[13px] font-semibold text-[#101828] dark:text-white">
                          {activity.action} &ndash; {activity.table_name}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                          by {activity.users?.full_name ?? "Library Owner"} &bull;{" "}
                          {new Date(activity.created_at).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </article>

            {/* Card 2: Upcoming Events */}
            <article className="flex min-w-0 flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" />
                  <h2 className="text-[15.5px] font-bold text-[#101828] dark:text-white">
                    Upcoming Events
                  </h2>
                </div>
                <Link
                  href="/admin/notifications"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="flex flex-1 flex-col justify-center space-y-3.5">
                {upcomingEvents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No upcoming events scheduled.
                  </p>
                ) : (
                  upcomingEvents.slice(0, 2).map((event) => {
                    const pubDate = event.published_at ? new Date(event.published_at) : new Date();
                    const day = pubDate.toLocaleDateString("en-IN", { day: "2-digit" });
                    const month = pubDate.toLocaleDateString("en-IN", { month: "short" });
                    return (
                      <div
                        key={event.id}
                        className="flex items-center justify-between gap-3 rounded-xl p-1.5 transition-colors hover:bg-[#F6FBFB] dark:hover:bg-[#162C2B]"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#E8F5F3] text-[#005F5B] dark:bg-[#193736] dark:text-[#A8DCD5]">
                            <span className="text-[15px] font-bold leading-none">{day}</span>
                            <span className="mt-1 text-[11px] font-medium leading-none">
                              {month}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#101828] dark:text-white">
                              {event.title}
                            </p>
                            <p className="mt-0.5 truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                              {event.message}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#E6F4F2] px-3 py-1 text-[11px] font-semibold text-[#005F5B] dark:bg-[#193736] dark:text-[#A8DCD5]">
                          {event.notification_type || "Event"}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </article>

            {/* Card 3: Quick Actions */}
            <article className="flex min-w-0 flex-col rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] sm:p-6">
              <div className="mb-4 flex items-center gap-2.5">
                <Zap className="h-[18px] w-[18px] text-[#005F5B] dark:text-[#A8DCD5]" />
                <h2 className="text-[15.5px] font-bold text-[#101828] dark:text-white">
                  Quick Actions
                </h2>
              </div>

              <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                {[
                  ["Add Book", "/admin/books", BookOpen],
                  ["Add Member", "/admin/students", UserPlus],
                  ["Book Seat", "/admin/study-halls", Armchair],
                  ["View Reports", "/admin/reports", BarChart3],
                ].map(([label, href, Icon]) => (
                  <Link
                    key={href}
                    href={href}
                    className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-[#F0F8F7] px-2 py-5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E1F2EF] dark:bg-[#162C2B] dark:hover:bg-[#1E3B39]"
                  >
                    <Icon
                      className="h-6 w-6 text-[#005F5B] transition-transform duration-200 group-hover:scale-110 dark:text-[#A8DCD5]"
                      strokeWidth={2}
                    />
                    <span className="text-[12px] font-semibold text-[#101828] dark:text-slate-100">
                      {label}
                    </span>
                  </Link>
                ))}
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
