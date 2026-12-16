"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, GraduationCap, Clock, Users, BookOpen, Armchair, CreditCard, TrendingUp, Bell, ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend, } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { LoadingState, PillSelect } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
import DashboardWelcome from "@/components/DashboardWelcome";
export default function AdminDashboardPage() {
    const [preset, setPreset] = useState("monthly");
    const [activeRange, setActiveRange] = useState({ preset: "monthly" });
    const [customStart, setCustomStart] = useState("");
    const [customEnd, setCustomEnd] = useState("");
    const [dateRangeError, setDateRangeError] = useState("");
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
    const [branchChartData, setBranchChartData] = useState([]);
    const [trendData, setTrendData] = useState([]);
    const [recentRegistrations, setRecentRegistrations] = useState([]);
    const [recentActivities, setRecentActivities] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [processingRequestId, setProcessingRequestId] = useState(null);
    const [approvalError, setApprovalError] = useState("");
    const getDateRange = useCallback(() => {
        const now = new Date();
        const toDateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        if (activeRange.preset === "all") {
            return { start: null, end: null, startDate: null, endDate: null };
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
        return {
            start: start.toISOString(),
            end: end.toISOString(),
            startDate: toDateKey(start),
            endDate: toDateKey(end),
        };
    }, [activeRange]);
    const loadDashboard = useCallback(async () => {
        setLoading(true);
        const supabase = createClient();
        const { start, end, startDate, endDate } = getDateRange();
        const [branchesRes, studentsRes, staffRes, copiesRes, seatsRes, membershipsRes, paymentsRes, expensesRes, regReqRes, auditRes, notifRes,] = await Promise.all([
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
                ? supabase.from("expenses").select("id, branch_id, amount, expense_date").gte("expense_date", startDate).lte("expense_date", endDate)
                : supabase.from("expenses").select("id, branch_id, amount, expense_date"),
            supabase
                .from("student_registration_requests")
                .select("id, status, created_at, branches(name, code), students(enrollment_no, users(full_name, phone))")
                .eq("status", "pending")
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
            books: copies.filter((c) => c.branch_id === b.id).length,
            occupiedSeats: seats.filter((s) => s.branch_id === b.id && s.current_status === "occupied").length,
        }));
        setBranchChartData(chart);
        const dateMap = {};
        payments.forEach((p) => {
            const d = (p.paid_at || "").slice(0, 10);
            if (!d) return;
            dateMap[d] = dateMap[d] || { date: d.slice(5), sortDate: d, income: 0, expenses: 0 };
            dateMap[d].income += Number(p.amount || 0);
        });
        expenses.forEach((e) => {
            const d = (e.expense_date || "").slice(0, 10);
            if (!d) return;
            dateMap[d] = dateMap[d] || { date: d.slice(5), sortDate: d, income: 0, expenses: 0 };
            dateMap[d].expenses += Number(e.amount || 0);
        });
        setTrendData(Object.values(dateMap).sort((a, b) => a.sortDate.localeCompare(b.sortDate)).slice(-10).map(({ sortDate, ...point }) => point));
        setRecentRegistrations(regReqRes.data ?? []);
        setRecentActivities(auditRes.data ?? []);
        setNotifications(notifRes.data ?? []);
        setLoading(false);
    }, [getDateRange]);
    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);
    const reviewRegistration = async (request, status) => {
        if (status === "rejected" && !window.confirm(`Reject ${request.students?.users?.full_name ?? "this student's"} registration?`)) {
            return;
        }

        setProcessingRequestId(request.id);
        setApprovalError("");
        try {
            const response = await fetch("/api/admin/student-registrations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    requestId: request.id,
                    status,
                    rejectionReason: status === "rejected" ? "Declined by the Owner." : null,
                }),
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error ?? "Unable to update this registration.");
            }
            await loadDashboard();
        } catch (error) {
            setApprovalError(error.message ?? "Unable to update this registration.");
        } finally {
            setProcessingRequestId(null);
        }
    };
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
      <div className="space-y-5">
        <DashboardWelcome
          greeting="Good morning,"
          title="Sahyadri Library Owner!"
          subtitle="Welcome back! Here’s what’s happening across your library today."
          detail={`${stats.totalBranches} branches · ${stats.activeStudents} active students · ${stats.totalStaff} staff members`}
          actions={<div className="flex flex-wrap items-end gap-2 rounded-2xl border border-white/80 bg-white/75 p-2 shadow-sm backdrop-blur">
            <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Date range
              <PillSelect id="dashboard-date-range" value={preset} onChange={(event) => handlePresetChange(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0F5144]">
                <option value="today">Today</option><option value="weekly">This Week</option><option value="monthly">This Month</option><option value="all">All Time</option><option value="custom">Custom Range</option>
              </PillSelect>
            </label>
            {preset === "custom" && <>
              <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Start<input type="date" value={customStart} max={customEnd || undefined} onChange={(event) => setCustomStart(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700" /></label>
              <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">End<input type="date" value={customEnd} min={customStart || undefined} onChange={(event) => setCustomEnd(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700" /></label>
              <button type="button" onClick={applyCustomRange} className="rounded-lg bg-[#0B3D32] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0F5144]">Apply</button>
            </>}
          </div>}
        />
        {dateRangeError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">{dateRangeError}</p>}

        {loading ? <LoadingState label="Loading live metrics from Supabase..." /> : <>
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardKpiCard title="Total Books" value={stats.totalBooks.toLocaleString("en-IN")} subtitle={`${stats.availableBooks} available · ${stats.issuedBooks} issued`} icon={BookOpen} tone="teal" />
            <DashboardKpiCard title="Total Students" value={stats.totalStudents.toLocaleString("en-IN")} subtitle={`${stats.activeStudents} currently active`} icon={GraduationCap} tone="mint" />
            <DashboardKpiCard title="Total Branches" value={stats.totalBranches} subtitle="Across the library network" icon={Building2} tone="blue" />
            <DashboardKpiCard title="Total Staff" value={stats.totalStaff} subtitle="Library team members" icon={Users} tone="violet" />
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5 xl:col-span-3">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-sm font-bold text-slate-900">Library Overview</h2><p className="mt-1 text-xs text-slate-500">Income and expenses in the selected period</p></div>
                <Link href="/admin/finance" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5144] hover:underline">View details <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
              <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F5F9F7] p-3">
                <div><p className="text-[10px] font-medium text-slate-500">Income</p><p className="mt-1 truncate text-sm font-bold text-[#0B3D32]">₹{stats.totalIncome.toLocaleString("en-IN")}</p></div>
                <div><p className="text-[10px] font-medium text-slate-500">Expenses</p><p className="mt-1 truncate text-sm font-bold text-slate-700">₹{stats.totalExpenses.toLocaleString("en-IN")}</p></div>
                <div><p className="text-[10px] font-medium text-slate-500">Net</p><p className="mt-1 truncate text-sm font-bold text-emerald-700">₹{stats.netProfit.toLocaleString("en-IN")}</p></div>
              </div>
              <div className="h-56 sm:h-64">
                {trendData.length === 0 ? <div className="flex h-full items-center justify-center text-xs text-slate-400">No financial transactions in this period.</div> : <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#71817B" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#71817B" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2ECE7", boxShadow: "0 8px 24px rgba(12,54,42,0.08)" }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="income" name="Income (₹)" stroke="#0B3D32" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="expenses" name="Expenses (₹)" stroke="#8FC8B5" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5 xl:col-span-2">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div><h2 className="text-sm font-bold text-slate-900">Branch Performance</h2><p className="mt-1 text-xs text-slate-500">Active students and book copies by branch</p></div>
                <Link href="/admin/branches" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0F5144] hover:underline">View details <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
              <div className="h-[286px]">
                {branchChartData.length === 0 ? <div className="flex h-full items-center justify-center text-xs text-slate-400">No branch data available.</div> : <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData.slice(0, 5)} barSize={20} margin={{ top: 8, right: 4, left: -18, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#71817B" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#71817B" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2ECE7" }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="students" name="Students" fill="#0B3D32" radius={[5, 5, 0, 0]} />
                    <Bar dataKey="books" name="Books" fill="#A8D7C8" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>}
              </div>
            </article>
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-bold text-slate-900">Recent Activities</h2><Link href="/admin/settings" className="text-xs font-semibold text-[#0F5144] hover:underline">View all</Link></div>
              <div className="divide-y divide-slate-100">
                {recentActivities.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No recent audit activity.</p> : recentActivities.slice(0, 4).map((activity) => <div key={activity.id} className="flex gap-3 py-3">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#0F5144] ring-4 ring-[#E7F2ED]" />
                  <div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{activity.action} · {activity.table_name}</p><p className="mt-1 text-[10px] text-slate-500">by {activity.users?.full_name ?? "Library Owner"} · {new Date(activity.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p></div>
                </div>)}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
              <div className="mb-3"><h2 className="text-sm font-bold text-slate-900">Quick Actions</h2><p className="mt-1 text-xs text-slate-500">Jump into common tasks</p></div>
              <div className="grid grid-cols-2 gap-2.5">
                {[["Add Book", "/admin/books", BookOpen, "bg-[#E5F2ED]"], ["Add Member", "/admin/students", GraduationCap, "bg-[#EAF1FA]"], ["Book Seat", "/admin/study-halls", Armchair, "bg-[#FBF2DF]"], ["View Reports", "/admin/reports", TrendingUp, "bg-[#F0ECF8]"]].map(([label, href, Icon, tone]) => <Link key={href} href={href} className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-transparent bg-slate-50/70 p-3 text-center transition hover:border-[#D4E5DD] hover:bg-emerald-50">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone} text-[#0B3D32]`}><Icon className="h-5 w-5" /></span><span className="text-[11px] font-semibold text-slate-700">{label}</span>
                </Link>)}
              </div>
            </article>

            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
              <div className="mb-2"><h2 className="text-sm font-bold text-slate-900">Seat & Book Utilization</h2><p className="mt-1 text-xs text-slate-500">Current availability across the network</p></div>
              <div className="grid min-h-[204px] grid-cols-[1fr_1fr] items-center gap-1">
                <div className="h-[190px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: "Available Seats", value: stats.availableSeats }, { name: "Occupied Seats", value: stats.occupiedSeats }, { name: "Available Books", value: stats.availableBooks }, { name: "Issued Books", value: stats.issuedBooks }].filter((entry) => entry.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={73} paddingAngle={3}><Cell fill="#0B3D32" /><Cell fill="#6FB69A" /><Cell fill="#A8D7C8" /><Cell fill="#D5B36C" /></Pie><Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2ECE7" }} /></PieChart></ResponsiveContainer></div>
                <div className="space-y-3 text-[11px]">{[["Available seats", stats.availableSeats, "bg-[#0B3D32]"], ["Occupied seats", stats.occupiedSeats, "bg-[#6FB69A]"], ["Available books", stats.availableBooks, "bg-[#A8D7C8]"], ["Issued books", stats.issuedBooks, "bg-[#D5B36C]"]].map(([label, value, color]) => <div key={label} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} /><span className="min-w-0 flex-1 text-slate-500">{label}</span><strong className="text-slate-800">{value}</strong></div>)}</div>
              </div>
            </article>
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
              <div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Pending Student Approvals</h2><p className="mt-1 text-xs text-slate-500">{stats.pendingApprovals} requests awaiting review</p></div><Link href="/admin/students" className="text-xs font-semibold text-[#0F5144] hover:underline">View all</Link></div>
              {approvalError && <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{approvalError}</p>}
              <div className="divide-y divide-slate-100">{recentRegistrations.length === 0 ? <p className="py-5 text-center text-xs text-slate-400">No pending student registrations.</p> : recentRegistrations.map((request) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div><p className="text-xs font-semibold text-slate-800">{request.students?.users?.full_name ?? "Student"}</p><p className="mt-1 text-[10px] text-slate-500">{request.students?.enrollment_no} · {request.branches?.code}</p></div>
                <div className="flex gap-2"><button type="button" onClick={() => reviewRegistration(request, "approved")} disabled={processingRequestId === request.id} className="rounded-lg bg-[#0B3D32] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0F5144] disabled:opacity-50"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />Approve</button><button type="button" onClick={() => reviewRegistration(request, "rejected")} disabled={processingRequestId === request.id} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 disabled:opacity-50"><XCircle className="mr-1 inline h-3.5 w-3.5" />Reject</button></div>
              </div>)}</div>
            </article>
            <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
              <div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Announcements & Alerts</h2><p className="mt-1 text-xs text-slate-500">Recent library updates</p></div><Link href="/admin/notifications" className="text-xs font-semibold text-[#0F5144] hover:underline">Manage</Link></div>
              <div className="divide-y divide-slate-100">{notifications.length === 0 ? <p className="py-5 text-center text-xs text-slate-400">No announcements yet.</p> : notifications.slice(0, 4).map((notice) => <div key={notice.id} className="py-3"><p className="text-xs font-semibold text-slate-800">{notice.title}</p><p className="mt-1 line-clamp-2 text-[11px] leading-5 text-slate-500">{notice.message}</p></div>)}</div>
            </article>
          </section>
        </>}
      </div>
    );
}
