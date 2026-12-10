"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  GraduationCap,
  UserCheck,
  Clock,
  Users,
  BookOpen,
  BookCheck,
  BookMarked,
  Armchair,
  CheckCircle2,
  CreditCard,
  AlertCircle,
  IndianRupee,
  TrendingDown,
  TrendingUp,
  Bell,
  ArrowRight,
  Calendar,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { StatCard, StatusBadge, PageHeader, LoadingState } from "@/components/ui";

type DatePreset = "today" | "weekly" | "monthly" | "all" | "custom";

export default function AdminDashboardPage() {
  const [preset, setPreset] = useState<DatePreset>("monthly");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState({
    totalBranches: 0,
    totalStudents: 0,
    activeStudents: 0,
    pendingApprovals: 0,
    totalStaff: 0,
    totalBooks: 0,
    availableBooks: 0,
    issuedBooks: 0,
    totalSeats: 0,
    availableSeats: 0,
    occupiedSeats: 0,
    activeMemberships: 0,
    expiredMemberships: 0,
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
  });

  const [branchChartData, setBranchChartData] = useState<
    { name: string; income: number; expenses: number; students: number; occupiedSeats: number }[]
  >([]);
  const [recentRegistrations, setRecentRegistrations] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  const getDateRange = useCallback(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);

    if (preset === "today") {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { start: start.toISOString(), end: end.toISOString() };
    }
    if (preset === "weekly") {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      return { start: start.toISOString(), end: end.toISOString() };
    }
    if (preset === "monthly") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start: start.toISOString(), end: end.toISOString() };
    }
    if (preset === "custom" && customStart && customEnd) {
      return {
        start: new Date(customStart + "T00:00:00").toISOString(),
        end: new Date(customEnd + "T23:59:59").toISOString(),
      };
    }
    return { start: null, end: null };
  }, [preset, customStart, customEnd]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { start, end } = getDateRange();

    const [
      branchesRes,
      studentsRes,
      staffRes,
      copiesRes,
      seatsRes,
      membershipsRes,
      paymentsRes,
      expensesRes,
      regReqRes,
      auditRes,
      notifRes,
    ] = await Promise.all([
      supabase.from("branches").select("id, code, name, is_active").is("deleted_at", null),
      supabase.from("students").select("id, branch_id, status").is("deleted_at", null),
      supabase.from("staff").select("id, employment_status").is("deleted_at", null),
      supabase.from("book_copies").select("id, branch_id, availability_status").is("deleted_at", null),
      supabase.from("seats").select("id, branch_id, current_status").is("deleted_at", null),
      supabase.from("memberships").select("id, branch_id, status"),
      start && end
        ? supabase.from("payments").select("id, branch_id, amount, status, paid_at").gte("paid_at", start).lte("paid_at", end)
        : supabase.from("payments").select("id, branch_id, amount, status, paid_at"),
      start && end
        ? supabase.from("expenses").select("id, branch_id, amount, expense_date").gte("expense_date", start.slice(0, 10)).lte("expense_date", end.slice(0, 10))
        : supabase.from("expenses").select("id, branch_id, amount, expense_date"),
      supabase
        .from("student_registration_requests")
        .select("id, status, created_at, branches(name, code), students(enrollment_no, users(full_name, phone))")
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("audit_logs")
        .select("id, action, table_name, created_at, branches(code), users(full_name)")
        .order("created_at", { ascending: false })
        .limit(6),
      supabase
        .from("notifications")
        .select("id, title, message, notification_type, published_at")
        .order("published_at", { ascending: false })
        .limit(5),
    ]);

    const branches = branchesRes.data ?? [];
    const students = studentsRes.data ?? [];
    const staff = staffRes.data ?? [];
    const copies = copiesRes.data ?? [];
    const seats = seatsRes.data ?? [];
    const memberships = membershipsRes.data ?? [];
    const payments = (paymentsRes.data ?? []).filter((p) => p.status === "completed");
    const expenses = expensesRes.data ?? [];

    const totalIncome = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

    setStats({
      totalBranches: branches.length,
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.status === "approved").length,
      pendingApprovals: students.filter((s) => s.status === "pending").length,
      totalStaff: staff.length,
      totalBooks: copies.length,
      availableBooks: copies.filter((c) => c.availability_status === "available").length,
      issuedBooks: copies.filter((c) => c.availability_status === "issued").length,
      totalSeats: seats.length,
      availableSeats: seats.filter((s) => s.current_status === "available").length,
      occupiedSeats: seats.filter((s) => s.current_status === "occupied").length,
      activeMemberships: memberships.filter((m) => m.status === "active").length,
      expiredMemberships: memberships.filter((m) => m.status === "expired").length,
      totalIncome,
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
    });

    const chart = branches.map((b) => ({
      name: b.code,
      income: payments.filter((p) => p.branch_id === b.id).reduce((s, p) => s + Number(p.amount), 0),
      expenses: expenses.filter((e) => e.branch_id === b.id).reduce((s, e) => s + Number(e.amount), 0),
      students: students.filter((s) => s.branch_id === b.id && s.status === "approved").length,
      occupiedSeats: seats.filter((s) => s.branch_id === b.id && s.current_status === "occupied").length,
    }));
    setBranchChartData(chart);
    setRecentRegistrations(regReqRes.data ?? []);
    setRecentActivities(auditRes.data ?? []);
    setNotifications(notifRes.data ?? []);
    setLoading(false);
  }, [getDateRange]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Owner Dashboard"
        description="Centralized real-time overview across all library branches, study halls, and MPSC programs"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(["today", "weekly", "monthly", "all", "custom"] as DatePreset[]).map((p) => (
              <button
                key={p}
                onClick={() => setPreset(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  preset === p
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {p === "all" ? "All Time" : p}
              </button>
            ))}
            {preset === "custom" && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="text-xs text-slate-700 focus:outline-none"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="text-xs text-slate-700 focus:outline-none"
                />
              </div>
            )}
          </div>
        }
      />

      {loading ? (
        <LoadingState label="Loading live metrics from Supabase..." />
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Branches" value={stats.totalBranches} icon={Building2} color="blue" />
            <StatCard
              title="Total Students"
              value={stats.totalStudents}
              subtitle={`${stats.activeStudents} Active`}
              icon={GraduationCap}
              color="indigo"
            />
            <StatCard
              title="Active Students"
              value={stats.activeStudents}
              icon={UserCheck}
              color="emerald"
            />
            <StatCard
              title="Pending Approvals"
              value={stats.pendingApprovals}
              subtitle="Awaiting Owner review"
              icon={Clock}
              color="amber"
            />

            <StatCard title="Total Staff" value={stats.totalStaff} icon={Users} color="slate" />
            <StatCard
              title="Total Books"
              value={stats.totalBooks}
              subtitle={`${stats.availableBooks} Avail · ${stats.issuedBooks} Issued`}
              icon={BookOpen}
              color="violet"
            />
            <StatCard title="Available Books" value={stats.availableBooks} icon={BookCheck} color="emerald" />
            <StatCard title="Issued Books" value={stats.issuedBooks} icon={BookMarked} color="amber" />

            <StatCard
              title="Study Hall Seats"
              value={stats.totalSeats}
              subtitle={`${stats.availableSeats} Avail · ${stats.occupiedSeats} Occupied`}
              icon={Armchair}
              color="blue"
            />
            <StatCard title="Available Seats" value={stats.availableSeats} icon={CheckCircle2} color="emerald" />
            <StatCard title="Occupied Seats" value={stats.occupiedSeats} icon={Armchair} color="rose" />
            <StatCard
              title="Memberships"
              value={stats.activeMemberships}
              subtitle={`${stats.expiredMemberships} Expired`}
              icon={CreditCard}
              color="indigo"
            />

            <StatCard
              title="Total Income"
              value={`₹${stats.totalIncome.toLocaleString("en-IN")}`}
              icon={IndianRupee}
              color="emerald"
            />
            <StatCard
              title="Total Expenses"
              value={`₹${stats.totalExpenses.toLocaleString("en-IN")}`}
              icon={TrendingDown}
              color="rose"
            />
            <StatCard
              title="Net Profit"
              value={`₹${stats.netProfit.toLocaleString("en-IN")}`}
              icon={TrendingUp}
              color={stats.netProfit >= 0 ? "emerald" : "rose"}
            />
            <StatCard
              title="Expired Memberships"
              value={stats.expiredMemberships}
              icon={AlertCircle}
              color="amber"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">Branch-Wise Income vs Expenses (₹)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="income" name="Income (₹)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses (₹)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-4 text-sm font-semibold text-slate-900">Branch-Wise Active Students & Occupied Seats</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="students" name="Active Students" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="occupiedSeats" name="Occupied Seats" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom 3 Columns: Pending Registrations, Recent Activities, Notifications */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Pending/Recent Registrations */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Registration Requests</h2>
                <Link href="/admin/students" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  Review <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {recentRegistrations.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No registration requests yet.</p>
                ) : (
                  recentRegistrations.map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          {r.students?.users?.full_name ?? "Student"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {r.students?.enrollment_no} · {r.branches?.code}
                        </p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Recent Audit Activities */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Activities</h2>
                <Link href="/admin/settings" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  Audit Logs <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {recentActivities.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No recent audit logs recorded yet.</p>
                ) : (
                  recentActivities.map((a) => (
                    <div key={a.id} className="py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800">
                          {a.action} · {a.table_name}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(a.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        By {a.users?.full_name ?? "Owner"} {a.branches?.code ? `(${a.branches.code})` : ""}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Notifications */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Announcements & Alerts</h2>
                <Link href="/admin/notifications" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  Manage <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center py-6 text-slate-400">
                    <Bell className="h-6 w-6" />
                    <p className="mt-1 text-xs">No announcements yet.</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="py-2.5">
                      <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                      <p className="line-clamp-2 text-[11px] text-slate-500">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
