"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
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
  TrendingDown,
  TrendingUp,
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
import { LoadingState, StyledDropdown } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
import DashboardWelcome from "@/components/DashboardWelcome";

const PAGE_SIZE = 1000;

function toLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDate(dateString, days) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

function getRangeBounds(activeRange) {
  const today = toLocalDateString(new Date());
  if (activeRange.preset === "all") {
    return { preset: "all", start: null, endExclusive: null, startDate: null, endDate: today };
  }

  let startDate;
  let endDate = today;
  if (activeRange.preset === "today") {
    startDate = today;
  } else if (activeRange.preset === "weekly") {
    const monday = new Date(`${today}T00:00:00`);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    startDate = toLocalDateString(monday);
  } else if (activeRange.preset === "monthly") {
    startDate = `${today.slice(0, 7)}-01`;
  } else {
    startDate = activeRange.start;
    endDate = activeRange.end;
  }

  const start = new Date(`${startDate}T00:00:00`);
  const endExclusive = new Date(`${shiftDate(endDate, 1)}T00:00:00`);
  return {
    preset: activeRange.preset,
    start: start.toISOString(),
    endExclusive: endExclusive.toISOString(),
    startDate,
    endDate,
  };
}

function applyTimestampRange(query, column, range) {
  if (range.start) query = query.gte(column, range.start);
  if (range.endExclusive) query = query.lt(column, range.endExclusive);
  return query;
}

function applyDateRange(query, column, range) {
  if (range.startDate) query = query.gte(column, range.startDate);
  if (range.endDate && range.preset !== "all") query = query.lte(column, range.endDate);
  return query;
}

async function fetchAllRows(makeQuery) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await makeQuery().range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("Supabase returned an invalid dashboard result.");
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

function getBucketKey(value, granularity) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (granularity === "hour") {
    const hour = String(Math.floor(date.getHours() / 3) * 3).padStart(2, "0");
    return `${toLocalDateString(date)}T${hour}`;
  }
  if (granularity === "day") return toLocalDateString(date);
  if (granularity === "month") {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }
  return String(date.getFullYear());
}

function formatBucketLabel(key, granularity) {
  if (granularity === "hour") return `${key.slice(-2)}:00`;
  if (granularity === "year") return key;
  const date = new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00`);
  return date.toLocaleDateString("en-IN", granularity === "month"
    ? { month: "short", year: "2-digit" }
    : { day: "2-digit", month: "short" });
}

function buildOverviewSeries(circulations, students, range) {
  const datedRows = [
    ...circulations.map((row) => row.issued_at),
    ...students.map((row) => row.created_at),
  ].filter(Boolean);
  let startDate = range.startDate;
  if (!startDate) {
    const earliest = datedRows
      .map((value) => toLocalDateString(new Date(value)))
      .sort()[0];
    if (earliest) {
      startDate = earliest;
    } else {
      const fallback = new Date(`${range.endDate}T00:00:00`);
      fallback.setMonth(fallback.getMonth() - 11);
      startDate = toLocalDateString(fallback);
    }
  }

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${range.endDate}T00:00:00`);
  const elapsedDays = Math.max(1, Math.floor((end - start) / 86400000) + 1);
  const granularity = range.preset === "today"
    ? "hour"
    : elapsedDays <= 62
      ? "day"
      : elapsedDays <= 1095
        ? "month"
        : "year";
  const keys = [];

  if (granularity === "hour") {
    for (let hour = 0; hour < 24; hour += 3) {
      keys.push(`${range.endDate}T${String(hour).padStart(2, "0")}`);
    }
  } else if (granularity === "day") {
    for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      keys.push(toLocalDateString(date));
    }
  } else if (granularity === "month") {
    const date = new Date(start.getFullYear(), start.getMonth(), 1);
    while (date <= end) {
      keys.push(getBucketKey(date, "month"));
      date.setMonth(date.getMonth() + 1);
    }
  } else {
    for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) {
      keys.push(String(year));
    }
  }

  const counts = new Map(keys.map((key) => [key, { issued: 0, newMembers: 0 }]));
  for (const row of circulations) {
    const key = getBucketKey(row.issued_at, granularity);
    if (counts.has(key)) counts.get(key).issued += 1;
  }
  for (const row of students) {
    const key = getBucketKey(row.created_at, granularity);
    if (counts.has(key)) counts.get(key).newMembers += 1;
  }

  return keys.map((key) => ({
    month: formatBucketLabel(key, granularity),
    ...counts.get(key),
  }));
}

export default function AdminDashboardPage() {
  const [preset, setPreset] = useState("monthly");
  const [activeRange, setActiveRange] = useState({ preset: "monthly" });
  const [selectedBranchId, setSelectedBranchId] = useState("all");
  const [branches, setBranches] = useState([]);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [dateRangeError, setDateRangeError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const [stats, setStats] = useState({
    totalBranches: 0,
    totalStaff: 0,
    totalStudents: 0,
    totalBooks: 0,
    studyHallSeats: 0,
    availableSeats: 0,
    netProfit: 0,
    totalExpenses: 0,
  });
  const [overviewData, setOverviewData] = useState([]);
  const [branchChartData, setBranchChartData] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);

  const getDateRange = useCallback(() => getRangeBounds(activeRange), [activeRange]);

  const loadDashboard = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setLoadError("");
    const supabase = createClient();
    const range = getDateRange();
    const selectedBranchIdForQuery = selectedBranchId;
    const countCreated = (table, additionalFilter, hasDeletedAt = true) => {
      let query = supabase.from(table).select("id", { count: "exact", head: true });
      if (hasDeletedAt) query = query.is("deleted_at", null);
      if (additionalFilter) query = additionalFilter(query);
      if (selectedBranchIdForQuery !== "all") {
        const branchColumn = {
          branches: "id",
          staff: "primary_branch_id",
          students: "branch_id",
          book_copies: "branch_id",
          seats: "branch_id",
        }[table];
        if (branchColumn) query = query.eq(branchColumn, selectedBranchIdForQuery);
      }
      return applyTimestampRange(query, "created_at", range);
    };

    try {
      const { data: branchRows, error: branchError } = await supabase
        .from("branches")
        .select("id, code, name")
        .is("deleted_at", null)
        .order("id");
      if (branchError) throw branchError;
      if (!Array.isArray(branchRows)) throw new Error("Supabase returned invalid branch data.");
      if (currentRequestId !== requestId.current) return;
      setBranches(branchRows);

      const selectedBranchExists = branchRows.some((branch) => branch.id === selectedBranchIdForQuery);
      if (selectedBranchIdForQuery !== "all" && !selectedBranchExists) {
        setSelectedBranchId("all");
        return;
      }
      const scopeBranch = (query, column = "branch_id") => (
        selectedBranchIdForQuery === "all" ? query : query.eq(column, selectedBranchIdForQuery)
      );
      const scopedTimestampRows = (table, columns, timestampColumn, branchColumn = "branch_id") =>
        fetchAllRows(() => applyTimestampRange(
          scopeBranch(supabase.from(table).select(columns).order("id"), branchColumn),
          timestampColumn,
          range
        ));
      const scopedDateRows = (table, columns, dateColumn) =>
        fetchAllRows(() => applyDateRange(
          scopeBranch(supabase.from(table).select(columns).order("id")),
          dateColumn,
          range
        ));

      const [
        branchesCountRes,
        staffCountRes,
        studentsCountRes,
        booksCountRes,
        seatsCountRes,
        availableCountRes,
        activityRes,
        notificationsRes,
        studentRows,
        copyRows,
        staffRows,
        staffAssignmentRows,
        circulationRows,
        paymentRows,
        expenseRows,
      ] = await Promise.all([
        selectedBranchIdForQuery === "all"
          ? countCreated("branches")
          : Promise.resolve({ count: 1, error: null }),
        countCreated("staff"),
        countCreated("students"),
        countCreated("book_copies"),
        countCreated("seats"),
        scopeBranch(supabase.from("seats").select("id", { count: "exact", head: true }).is("deleted_at", null).eq("current_status", "available")),
        applyTimestampRange(
          scopeBranch(supabase
            .from("audit_logs")
            .select("id, action, table_name, created_at, branches(code), users(full_name)")
            .order("created_at", { ascending: false })
            .limit(3)),
          "created_at",
          range
        ),
        applyTimestampRange(
          (selectedBranchIdForQuery === "all"
            ? supabase
            .from("notifications")
            .select("id, title, message, notification_type, published_at")
            .order("published_at", { ascending: false })
            .limit(4)
            : supabase
              .from("notifications")
              .select("id, title, message, notification_type, published_at")
              .or(`branch_id.is.null,branch_id.eq.${selectedBranchIdForQuery}`)
              .order("published_at", { ascending: false })
              .limit(4)),
          "published_at",
          range
        ),
        scopedTimestampRows("students", "id, branch_id, status, created_at", "created_at"),
        scopedTimestampRows("book_copies", "id, branch_id, created_at", "created_at"),
        fetchAllRows(() => applyTimestampRange(
          supabase.from("staff").select("id, primary_branch_id, created_at").is("deleted_at", null).order("id"),
          "created_at",
          range
        )),
        selectedBranchIdForQuery === "all"
          ? Promise.resolve([])
          : fetchAllRows(() => supabase
            .from("staff_branch_assignments")
            .select("staff_id")
            .eq("branch_id", selectedBranchIdForQuery)
            .eq("is_active", true)
            .order("id")),
        scopedTimestampRows("book_circulations", "id, branch_id, issued_at", "issued_at"),
        fetchAllRows(() => applyTimestampRange(
          scopeBranch(supabase.from("payments")
            .select("id, branch_id, amount, paid_at")
            .eq("status", "completed")
            .order("id")),
          "paid_at",
          range
        )),
        scopedDateRows("expenses", "id, branch_id, amount, expense_date", "expense_date"),
      ]);

      const failedQuery = [
        branchesCountRes,
        staffCountRes,
        studentsCountRes,
        booksCountRes,
        seatsCountRes,
        availableCountRes,
        activityRes,
        notificationsRes,
      ].find((result) => result.error);
      if (failedQuery) throw failedQuery.error;
      const countResults = [
        branchesCountRes,
        staffCountRes,
        studentsCountRes,
        booksCountRes,
        seatsCountRes,
        availableCountRes,
      ];
      if (countResults.some((result) => !Number.isInteger(result.count))) {
        throw new Error("Supabase did not return all dashboard counts.");
      }
      if (!Array.isArray(activityRes.data) || !Array.isArray(notificationsRes.data)) {
        throw new Error("Supabase returned invalid activity or event data.");
      }
      if (currentRequestId !== requestId.current) return;

      const totalIncome = paymentRows.reduce((total, payment) => total + Number(payment.amount), 0);
      const totalExpenses = expenseRows.reduce((total, expense) => total + Number(expense.amount), 0);
      const assignedStaffIds = new Set(staffAssignmentRows.map((assignment) => assignment.staff_id));
      const staffIds = new Set(staffRows
        .filter((staffMember) => staffMember.primary_branch_id === selectedBranchIdForQuery
          || assignedStaffIds.has(staffMember.id))
        .map((staffMember) => staffMember.id));
      setStats({
        totalBranches: branchesCountRes.count,
        totalStaff: selectedBranchIdForQuery === "all" ? staffCountRes.count : staffIds.size,
        totalStudents: studentsCountRes.count,
        totalBooks: booksCountRes.count,
        studyHallSeats: seatsCountRes.count,
        availableSeats: availableCountRes.count ?? 0,
        netProfit: totalIncome - totalExpenses,
        totalExpenses,
      });

      setOverviewData(buildOverviewSeries(circulationRows, studentRows, range));
      const studentsByBranch = new Map();
      const booksByBranch = new Map();
      for (const student of studentRows) {
        if (student.status === "approved") {
          studentsByBranch.set(student.branch_id, (studentsByBranch.get(student.branch_id) ?? 0) + 1);
        }
      }
      for (const copy of copyRows) {
        booksByBranch.set(copy.branch_id, (booksByBranch.get(copy.branch_id) ?? 0) + 1);
      }
      const visibleBranches = selectedBranchIdForQuery === "all"
        ? branchRows
        : branchRows.filter((branch) => branch.id === selectedBranchIdForQuery);
      setBranchChartData(visibleBranches.map((branch) => ({
        name: branch.name || branch.code,
        students: studentsByBranch.get(branch.id) ?? 0,
        books: booksByBranch.get(branch.id) ?? 0,
      })));
      setRecentActivities(activityRes.data);
      setUpcomingEvents(notificationsRes.data);
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setLoadError(error?.message ?? "Could not load dashboard data.");
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [getDateRange, selectedBranchId]);

  useEffect(() => {
    loadDashboard();
    return () => {
      requestId.current += 1;
    };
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
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <StyledDropdown
              label="Dashboard date range"
              value={preset}
              onChange={handlePresetChange}
              className="w-[150px] shrink-0"
              triggerClassName="!min-h-9 rounded-xl border-[#E5EEEE] bg-white px-3 py-2 text-xs font-semibold text-[#101828] shadow-xs dark:border-[#1E3534] dark:bg-[#112222] dark:text-white"
              options={[
                { value: "today", label: "Today" },
                { value: "weekly", label: "This Week" },
                { value: "monthly", label: "This Month" },
                { value: "all", label: "All Time" },
                { value: "custom", label: "Custom Range" },
              ]}
            />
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

      <div
        className="flex min-w-0 gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label="Filter dashboard by branch"
      >
        <button
          type="button"
          aria-pressed={selectedBranchId === "all"}
          onClick={() => setSelectedBranchId("all")}
          className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
            selectedBranchId === "all"
              ? "border-[#005F5B] bg-[#005F5B] text-white shadow-sm"
              : "border-[#D5E2DD] bg-white text-[#0B3D33] hover:border-[#9BBDB1] hover:bg-[#F3F8F6]"
          }`}
        >
          All Branches
        </button>
        {branches.map((branch) => (
          <button
            key={branch.id}
            type="button"
            aria-pressed={selectedBranchId === branch.id}
            onClick={() => setSelectedBranchId(branch.id)}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
              selectedBranchId === branch.id
                ? "border-[#005F5B] bg-[#005F5B] text-white shadow-sm"
                : "border-[#D5E2DD] bg-white text-[#0B3D33] hover:border-[#9BBDB1] hover:bg-[#F3F8F6]"
            }`}
          >
            {branch.name || branch.code}
          </button>
        ))}
      </div>

      {dateRangeError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700"
        >
          {dateRangeError}
        </p>
      )}

      {loadError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Dashboard data could not be loaded: {loadError}
        </p>
      )}

      {loading ? <LoadingState label="Loading live metrics from Supabase..." /> : loadError ? null : (
        <>
          <section
            aria-label="Library statistics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <DashboardKpiCard
              title="Total Branches"
              value={stats.totalBranches.toLocaleString("en-IN")}
              icon={Building2}
              tone="teal"
              href="/admin/branches?tab=branches"
            />
            <DashboardKpiCard
              title="Total Staff"
              value={stats.totalStaff.toLocaleString("en-IN")}
              icon={Users}
              tone="mint"
              href="/admin/branches?tab=staff"
            />
            <DashboardKpiCard
              title="Total Students"
              value={stats.totalStudents.toLocaleString("en-IN")}
              icon={GraduationCap}
              tone="blue"
              href="/admin/students"
            />
            <DashboardKpiCard
              title="Total Books"
              value={stats.totalBooks.toLocaleString("en-IN")}
              icon={BookOpen}
              tone="violet"
              href="/admin/books"
            />
            <DashboardKpiCard
              title="Study Hall Seats"
              value={stats.studyHallSeats.toLocaleString("en-IN")}
              icon={Armchair}
              tone="teal"
              href="/admin/study-halls"
            />
            <DashboardKpiCard
              title="Available Study Hall Seats"
              value={stats.availableSeats.toLocaleString("en-IN")}
              icon={Armchair}
              tone="teal"
              href="/admin/study-halls?status=available"
            />
            <DashboardKpiCard
              title="Net Profit"
              value={`₹${stats.netProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
              icon={TrendingUp}
              tone="mint"
              href="/admin/finance"
            />
            <DashboardKpiCard
              title="Total Expenses"
              value={`₹${stats.totalExpenses.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`}
              icon={TrendingDown}
              tone="rose"
              href="/admin/finance?tab=expenses"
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
