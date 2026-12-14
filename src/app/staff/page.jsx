"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus, GraduationCap, Clock, BookOpen, BookMarked, AlertTriangle, BookCheck, Armchair, UserCheck, IndianRupee, CreditCard, CheckCircle2, } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

const KPI_ICON_TONES = {
    teal: "bg-[#E0F2FE] text-[#01526D]",
    active: "bg-[#DCFCE7] text-[#10B981]",
    pending: "bg-[#FEF3C7] text-[#F59E0B]",
    overdue: "bg-[#FEE2E2] text-[#EF4444]",
};

function StaffKpiCard({ title, value, caption, icon: Icon, tone = "teal" }) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">{title}</p>
            <p className="mt-1.5 text-2xl font-bold leading-none text-[#0F172A]">{value}</p>
            <p className="mt-1 truncate text-xs leading-4 text-[#64748B]">{caption}</p>
          </div>
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${KPI_ICON_TONES[tone]}`}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        </div>
      </div>
    );
}

export default function StaffDashboardPage() {
    const { branchId } = useStaffContext();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        todayRegistered: 0,
        activeStudents: 0,
        pendingRequests: 0,
        todayIssues: 0,
        booksIssued: 0,
        booksDueToday: 0,
        overdueBooks: 0,
        availableBooks: 0,
        totalSeats: 0,
        availableSeats: 0,
        occupiedSeats: 0,
        todayAttendance: 0,
        todayCollection: 0,
        pendingPayments: 0,
    });
    const [recentRegs, setRecentRegs] = useState([]);
    const [recentCirc, setRecentCirc] = useState([]);
    const [todayCheckIns, setTodayCheckIns] = useState([]);
    const [expiringMems, setExpiringMems] = useState([]);
    const [recentPays, setRecentPays] = useState([]);
    const loadDashboard = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const next7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        const [stuRes, reqRes, cpRes, circRes, seatRes, attRes, payRes, fineRes, memRes] = await Promise.all([
            supabase.from("students").select("id, status, created_at").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("student_registration_requests").select("id, status, created_at, students(enrollment_no, users(full_name))").eq("branch_id", branchId).order("created_at", { ascending: false }),
            supabase.from("book_copies").select("id, availability_status").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("book_circulations").select("id, issued_at, due_date, status, students(users(full_name)), book_copies(barcode, books(title))").eq("branch_id", branchId).order("issued_at", { ascending: false }),
            supabase.from("seats").select("id, current_status").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("student_attendance").select("id, check_in_at, check_out_at, status, students(enrollment_no, users(full_name)), seats(seat_number)").eq("branch_id", branchId).eq("attendance_date", today).order("check_in_at", { ascending: false }),
            supabase.from("payments").select("id, amount, payment_for, status, paid_at, students(users(full_name))").eq("branch_id", branchId).order("paid_at", { ascending: false }),
            supabase.from("book_fines").select("id, amount").eq("branch_id", branchId).eq("status", "unpaid"),
            supabase.from("memberships").select("id, end_date, students(enrollment_no, users(full_name)), membership_plans(name)").eq("branch_id", branchId).eq("status", "active").lte("end_date", next7).order("end_date"),
        ]);
        const students = stuRes.data ?? [];
        const reqs = reqRes.data ?? [];
        const copies = cpRes.data ?? [];
        const circs = circRes.data ?? [];
        const seats = seatRes.data ?? [];
        const atts = attRes.data ?? [];
        const pays = payRes.data ?? [];
        const fines = fineRes.data ?? [];
        const activeCircs = circs.filter((c) => c.status === "issued" || c.status === "overdue");
        setStats({
            todayRegistered: students.filter((s) => s.created_at?.slice(0, 10) === today).length,
            activeStudents: students.filter((s) => s.status === "approved").length,
            pendingRequests: reqs.filter((r) => r.status === "pending").length,
            todayIssues: circs.filter((c) => c.issued_at?.slice(0, 10) === today).length,
            booksIssued: copies.filter((c) => c.availability_status === "issued").length,
            booksDueToday: activeCircs.filter((c) => c.due_date === today).length,
            overdueBooks: activeCircs.filter((c) => c.due_date < today).length,
            availableBooks: copies.filter((c) => c.availability_status === "available").length,
            totalSeats: seats.length,
            availableSeats: seats.filter((s) => s.current_status === "available").length,
            occupiedSeats: seats.filter((s) => s.current_status === "occupied").length,
            todayAttendance: atts.length,
            todayCollection: pays.filter((p) => p.status === "completed" && p.paid_at?.slice(0, 10) === today).reduce((s, p) => s + Number(p.amount), 0),
            pendingPayments: fines.reduce((s, f) => s + Number(f.amount), 0) + pays.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0),
        });
        setRecentRegs(reqs.slice(0, 5));
        setRecentCirc(circs.slice(0, 5));
        setTodayCheckIns(atts.slice(0, 5));
        setExpiringMems((memRes.data ?? []).slice(0, 5));
        setRecentPays(pays.slice(0, 5));
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const seatBreakdown = [
        { name: "Available Seats", value: stats.availableSeats, color: "#01526D" },
        { name: "Occupied Seats", value: stats.occupiedSeats, color: "#0EA5E9" },
        { name: "Booked / Reserved", value: Math.max(0, stats.totalSeats - stats.availableSeats - stats.occupiedSeats), color: "#CBD5E1" },
    ].filter((entry) => entry.value > 0);
    const inventoryData = [
        { status: "Available", count: stats.availableBooks, color: "#01526D" },
        { status: "Issued", count: stats.booksIssued, color: "#0EA5E9" },
        { status: "Overdue", count: stats.overdueBooks, color: "#EF4444" },
    ];
    const operationsData = [
        { metric: "Active Students", value: stats.activeStudents, color: "#01526D" },
        { metric: "Today Issues", value: stats.todayIssues, color: "#0EA5E9" },
        { metric: "Attendance", value: stats.todayAttendance, color: "#01526D" },
        { metric: "Pending Req", value: stats.pendingRequests, color: "#0EA5E9" },
    ];
    const capacityData = [
        { stage: "Students", students: stats.activeStudents, seats: null, attendance: null },
        { stage: "Total Seats", students: null, seats: stats.totalSeats, attendance: null },
        { stage: "Available", students: null, seats: stats.availableSeats, attendance: null },
        { stage: "Occupied", students: null, seats: stats.occupiedSeats, attendance: null },
        { stage: "Attendance", students: null, seats: null, attendance: stats.todayAttendance },
    ];
    const availableSeatPercentage = stats.totalSeats > 0
        ? Math.round((stats.availableSeats / stats.totalSeats) * 100)
        : 0;

    return (<div className="space-y-6">
      <PageHeader title="Librarian Branch Dashboard" description="Real-time daily operations for your assigned branch" actions={<div className="flex flex-wrap gap-2">
            <Link href="/staff/students" className="rounded-lg bg-[#01526D] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#013F55]">
              + Register Student
            </Link>
            <Link href="/staff/books" className="rounded-lg bg-[#E0F2FE] px-3 py-2 text-xs font-bold text-[#01526D] transition-colors hover:bg-sky-100">
              Issue / Return Book
            </Link>
            <Link href="/staff/attendance" className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50">
              Check In / Out
            </Link>
            <Link href="/staff/payments" className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50">
              Collect Payment
            </Link>
          </div>}/>

      {loading ? (<LoadingState label="Loading branch metrics..."/>) : (<>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <StaffKpiCard title="Today's Registrations" value={stats.todayRegistered} caption="New sign-ups today" icon={UserPlus} tone="teal"/>
            <StaffKpiCard title="Active Students" value={stats.activeStudents} caption="Currently enrolled" icon={GraduationCap} tone="active"/>
            <StaffKpiCard title="Pending Requests" value={stats.pendingRequests} caption="Awaiting approval" icon={Clock} tone="pending"/>
            <StaffKpiCard title="Today's Book Issues" value={stats.todayIssues} caption="Checked out today" icon={BookMarked} tone="teal"/>
            <StaffKpiCard title="Overdue Books" value={stats.overdueBooks} caption="Requires follow-up" icon={AlertTriangle} tone="overdue"/>
            <StaffKpiCard title="Available Books" value={stats.availableBooks} caption="Ready for issue" icon={BookCheck} tone="active"/>
            <StaffKpiCard title="Available Seats" value={stats.availableSeats} caption={`${availableSeatPercentage}% capacity free`} icon={CheckCircle2} tone="active"/>
            <StaffKpiCard title="Today's Attendance" value={stats.todayAttendance} caption="Checked in today" icon={UserCheck} tone="teal"/>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#0F172A]">Seat Occupancy Breakdown</h2>
                <p className="text-xs text-[#64748B]">Live study hall seat distribution</p>
              </div>
              <div className="relative h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={seatBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {seatBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0" }}/>
                    <Legend wrapperStyle={{ fontSize: 12 }}/>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 text-center">
                  <p className="text-xl font-bold leading-none text-[#0F172A]">{stats.totalSeats}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">Total Seats</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#0F172A]">Book Inventory Status</h2>
                <p className="text-xs text-[#64748B]">Available, issued, and overdue copies</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={inventoryData}
                    layout="vertical"
                    barSize={20}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false}/>
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false}/>
                    <YAxis type="category" dataKey="status" width={75} tick={{ fontSize: 12, fill: "#0F172A" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0" }}/>
                    <Bar dataKey="count" name="Copies" radius={[0, 6, 6, 0]}>
                      {inventoryData.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#0F172A]">Daily Operations Summary</h2>
                <p className="text-xs text-[#64748B]">Today&apos;s branch activity overview</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={operationsData} barSize={32}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false}/>
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false}/>
                    <YAxis allowDecimals={false} tickFormatter={(value) => Math.round(value)} tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0" }}/>
                    <Bar dataKey="value" name="Count" radius={[6, 6, 0, 0]}>
                      {operationsData.map((entry) => (
                        <Cell key={entry.metric} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#0F172A]">Branch Capacity & Usage</h2>
                <p className="text-xs text-[#64748B]">Students, seats, and today&apos;s attendance</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={capacityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0"/>
                    <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0" }}/>
                    <defs>
                      <linearGradient id="capacity-seat-gradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#01526D" stopOpacity={0.15}/>
                        <stop offset="100%" stopColor="#01526D" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Line type="monotone" dataKey="students" name="Students" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 4, fill: "#0EA5E9", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#0EA5E9" }}/>
                    <Area type="monotone" dataKey="seats" name="Seats" stroke="#01526D" strokeWidth={2.5} fill="url(#capacity-seat-gradient)" dot={{ r: 4, fill: "#01526D", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#01526D" }}/>
                    <Line type="monotone" dataKey="attendance" name="Attendance" stroke="#38BDF8" strokeWidth={2.5} dot={{ r: 4, fill: "#38BDF8", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#38BDF8" }}/>
                    <Legend verticalAlign="bottom" align="center" layout="horizontal" height={28} iconType="circle" wrapperStyle={{ color: "#64748B", fontSize: 12 }}/>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Today&apos;s Check-Ins & Check-Outs</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {todayCheckIns.length === 0 ? (<p className="py-4 text-slate-400">No student check-ins today.</p>) : (todayCheckIns.map((a) => (<div key={a.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{a.students?.users?.full_name}</p>
                        <p className="text-slate-500">Seat: {a.seats?.seat_number ?? "—"} · In: {new Date(a.check_in_at).toLocaleTimeString()}</p>
                      </div>
                      <StatusBadge status={a.status}/>
                    </div>)))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Recent Book Transactions</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {recentCirc.length === 0 ? (<p className="py-4 text-slate-400">No book transactions yet.</p>) : (recentCirc.map((c) => (<div key={c.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{c.book_copies?.books?.title}</p>
                        <p className="text-slate-500">{c.students?.users?.full_name} · Due: {c.due_date}</p>
                      </div>
                      <StatusBadge status={c.status}/>
                    </div>)))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Recent Registrations & Expiry Alerts</h2>
              <div className="space-y-2 text-xs">
                {recentRegs.map((r) => (<div key={r.id} className="flex items-center justify-between rounded border border-slate-100 px-3 py-2">
                    <span className="font-medium">{r.students?.users?.full_name} ({r.students?.enrollment_no})</span>
                    <StatusBadge status={r.status}/>
                  </div>))}
                {expiringMems.map((m) => (<div key={m.id} className="flex items-center justify-between rounded border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                    <span>Expiring: <strong>{m.students?.users?.full_name}</strong> ({m.membership_plans?.name})</span>
                    <strong>{m.end_date}</strong>
                  </div>))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Recent Branch Payments</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {recentPays.length === 0 ? (<p className="py-4 text-slate-400">No payments recorded yet.</p>) : (recentPays.map((p) => (<div key={p.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{p.students?.users?.full_name ?? "Student"}</p>
                        <p className="capitalize text-slate-500">{p.payment_for.replace("_", " ")} · {p.paid_at?.slice(0, 10)}</p>
                      </div>
                      <strong className="text-emerald-700">₹{Number(p.amount).toLocaleString("en-IN")}</strong>
                    </div>)))}
              </div>
            </div>
          </div>
        </>)}
    </div>);
}
