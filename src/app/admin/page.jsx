"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, GraduationCap, Clock, Users, BookOpen, Armchair, CreditCard, TrendingUp, Bell, ArrowRight, Calendar, CheckCircle2, XCircle } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend, } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { StatCard, PageHeader, LoadingState } from "@/components/ui";
export default function AdminDashboardPage() {
    const [preset, setPreset] = useState("monthly");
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
    const [branchChartData, setBranchChartData] = useState([]);
    const [trendData, setTrendData] = useState([]);
    const [recentRegistrations, setRecentRegistrations] = useState([]);
    const [recentActivities, setRecentActivities] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [processingRequestId, setProcessingRequestId] = useState(null);
    const [approvalError, setApprovalError] = useState("");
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
                ? supabase.from("expenses").select("id, branch_id, amount, expense_date").gte("expense_date", start.slice(0, 10)).lte("expense_date", end.slice(0, 10))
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
            occupiedSeats: seats.filter((s) => s.branch_id === b.id && s.current_status === "occupied").length,
        }));
        setBranchChartData(chart);
        const dateMap = {};
        payments.forEach((p) => {
            const d = (p.paid_at || "").slice(0, 10);
            if (!d) return;
            dateMap[d] = dateMap[d] || { date: d.slice(5), income: 0, expenses: 0 };
            dateMap[d].income += Number(p.amount || 0);
        });
        expenses.forEach((e) => {
            const d = (e.expense_date || "").slice(0, 10);
            if (!d) return;
            dateMap[d] = dateMap[d] || { date: d.slice(5), income: 0, expenses: 0 };
            dateMap[d].expenses += Number(e.amount || 0);
        });
        setTrendData(Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date)).slice(-10));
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
    return (    <div className="space-y-5">
      <PageHeader title="Library overview" description="One clear view of branch activity, collections, and finances." actions={<div className="flex flex-wrap items-center gap-2">
            {["today", "weekly", "monthly", "all", "custom"].map((p) => (<button key={p} onClick={() => setPreset(p)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${preset === p
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                {p === "all" ? "All Time" : p}
              </button>))}
            {preset === "custom" && (<div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400"/>
                <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="text-xs text-slate-700 focus:outline-none"/>
                <span className="text-xs text-slate-400">to</span>
                <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="text-xs text-slate-700 focus:outline-none"/>
              </div>)}
          </div>}/>

      {loading ? (<LoadingState label="Loading live metrics from Supabase..."/>) : (<>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Branches" value={stats.totalBranches} icon={Building2} color="blue"/>
            <StatCard title="Total Students" value={stats.totalStudents} subtitle={`${stats.activeStudents} Active`} icon={GraduationCap} color="indigo"/>
            <StatCard title="Pending Approvals" value={stats.pendingApprovals} subtitle="Awaiting Owner review" icon={Clock} color="amber"/>
            <StatCard title="Total Staff" value={stats.totalStaff} icon={Users} color="slate"/>
            <StatCard title="Total Books" value={stats.totalBooks} subtitle={`${stats.availableBooks} Avail · ${stats.issuedBooks} Issued`} icon={BookOpen} color="violet"/>
            <StatCard title="Study Hall Seats" value={stats.totalSeats} subtitle={`${stats.availableSeats} Avail · ${stats.occupiedSeats} Occupied`} icon={Armchair} color="blue"/>
            <StatCard title="Memberships" value={stats.activeMemberships} subtitle={`${stats.expiredMemberships} Expired`} icon={CreditCard} color="indigo"/>
            <StatCard title="Net Profit" value={`₹${stats.netProfit.toLocaleString("en-IN")}`} icon={TrendingUp} color={stats.netProfit >= 0 ? "emerald" : "rose"}/>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* 1. Line Chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Revenue & expense trend</h2>
                <p className="text-xs text-slate-500">Daily cashflow across all branches</p>
              </div>
              <div className="h-64">
                {trendData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No financial transactions in selected period.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                      <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                      <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}/>
                      <Legend wrapperStyle={{ fontSize: 12 }}/>
                      <Line type="monotone" dataKey="income" name="Income (₹)" stroke="#08645B" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }}/>
                      <Line type="monotone" dataKey="expenses" name="Expenses (₹)" stroke="#08645B" strokeWidth={2.5} dot={{ r: 4 }}/>
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* 2. Column Chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Branch income & expenses</h2>
                <p className="text-xs text-slate-500">Branch-by-branch financial comparison</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData} barSize={28}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false}/>
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}/>
                    <Legend wrapperStyle={{ fontSize: 12 }}/>
                    <Bar dataKey="income" name="Income (₹)" fill="#08645B" radius={[6, 6, 0, 0]}/>
                    <Bar dataKey="expenses" name="Expenses (₹)" fill="#08645B" radius={[6, 6, 0, 0]}/>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Horizontal Bar Chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Branch members & seat usage</h2>
                <p className="text-xs text-slate-500">Active capacity utilization per branch</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData} layout="vertical" barSize={16}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false}/>
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 12, fill: "#1f2937" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}/>
                    <Legend wrapperStyle={{ fontSize: 12 }}/>
                    <Bar dataKey="students" name="Active Students" fill="#08645B" radius={[0, 6, 6, 0]}/>
                    <Bar dataKey="occupiedSeats" name="Occupied Seats" fill="#08645B" radius={[0, 6, 6, 0]}/>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Donut Pie Chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Resource & occupancy share</h2>
                <p className="text-xs text-slate-500">Seats and library book inventory status</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Available Seats", value: stats.availableSeats },
                        { name: "Occupied Seats", value: stats.occupiedSeats },
                        { name: "Available Books", value: stats.availableBooks },
                        { name: "Issued Books", value: stats.issuedBooks },
                      ].filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      <Cell fill="#08645B" stroke="#fff" strokeWidth={2} />
                      <Cell fill="#334155" stroke="#fff" strokeWidth={2} />
                      <Cell fill="#55A99A" stroke="#fff" strokeWidth={2} />
                      <Cell fill="#D6A84F" stroke="#fff" strokeWidth={2} />
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }}/>
                    <Legend wrapperStyle={{ fontSize: 12 }}/>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom 3 Columns: Pending Registrations, Recent Activities, Notifications */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Pending/Recent Registrations */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Pending Student Approvals</h2>
                <Link href="/admin/students" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  All requests <ArrowRight className="h-3 w-3"/>
                </Link>
              </div>
              {approvalError && <p role="alert" className="mb-2 rounded-md bg-rose-50 px-2.5 py-2 text-xs text-rose-700">{approvalError}</p>}
              <div className="divide-y divide-slate-100">
                {recentRegistrations.length === 0 ? (<p className="py-6 text-center text-xs text-slate-500">No pending student registrations.</p>) : (recentRegistrations.map((r) => (<div key={r.id} className="flex flex-col gap-2 py-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          {r.students?.users?.full_name ?? "Student"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {r.students?.enrollment_no} · {r.branches?.code}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => reviewRegistration(r, "approved")}
                          disabled={processingRequestId === r.id}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewRegistration(r, "rejected")}
                          disabled={processingRequestId === r.id}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>)))}
              </div>
            </div>

            {/* Recent Audit Activities */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Activities</h2>
                <Link href="/admin/settings" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  Audit Logs <ArrowRight className="h-3 w-3"/>
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {recentActivities.length === 0 ? (<p className="py-6 text-center text-xs text-slate-500">No recent audit logs recorded yet.</p>) : (recentActivities.map((a) => (<div key={a.id} className="py-2.5">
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
                    </div>)))}
              </div>
            </div>

            {/* Notifications */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Announcements & Alerts</h2>
                <Link href="/admin/notifications" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
                  Manage <ArrowRight className="h-3 w-3"/>
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {notifications.length === 0 ? (<div className="flex flex-col items-center py-6 text-slate-400">
                    <Bell className="h-6 w-6"/>
                    <p className="mt-1 text-xs">No announcements yet.</p>
                  </div>) : (notifications.map((n) => (<div key={n.id} className="py-2.5">
                      <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                      <p className="line-clamp-2 text-[11px] text-slate-500">{n.message}</p>
                    </div>)))}
              </div>
            </div>
          </div>
        </>)}
    </div>);
}
