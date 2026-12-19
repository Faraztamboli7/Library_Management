"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus, GraduationCap, BookOpen, BookMarked, Armchair, UserCheck, IndianRupee, Lock, CreditCard, AlertTriangle } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { StatusBadge, LoadingState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
import DashboardWelcome from "@/components/DashboardWelcome";

export default function StaffDashboardPage() {
    const { branchId, ctx } = useStaffContext();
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
        totalLockers: 0,
        availableLockers: 0,
        expiringMemberships: 0,
        todayAttendance: 0,
        todayCollection: 0,
        pendingFinesAmount: 0,
        pendingFinesCount: 0,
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
        const [stuRes, reqRes, cpRes, circRes, seatRes, lockerRes, attRes, payRes, fineRes, memRes] = await Promise.all([
            supabase.from("students").select("id, status, created_at").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("student_registration_requests").select("id, status, created_at, students(enrollment_no, users(full_name))").eq("branch_id", branchId).order("created_at", { ascending: false }),
            supabase.from("book_copies").select("id, availability_status").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("book_circulations").select("id, issued_at, due_date, status, students(users(full_name)), book_copies(barcode, books(title))").eq("branch_id", branchId).order("issued_at", { ascending: false }),
            supabase.from("seats").select("id, current_status").eq("branch_id", branchId).is("deleted_at", null),
            supabase.from("lockers").select("id, status").eq("branch_id", branchId).is("deleted_at", null),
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
        const lockers = lockerRes.data ?? [];
        const atts = attRes.data ?? [];
        const pays = payRes.data ?? [];
        const fines = fineRes.data ?? [];
        const expiring = memRes.data ?? [];
        const activeCircs = circs.filter((c) => c.status === "issued" || c.status === "overdue");
        const pendingFinesAmount = fines.reduce((s, f) => s + Number(f.amount), 0);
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
            totalLockers: lockers.length,
            availableLockers: lockers.filter((l) => l.status === "available").length,
            expiringMemberships: expiring.length,
            todayAttendance: atts.length,
            todayCollection: pays.filter((p) => p.status === "completed" && p.paid_at?.slice(0, 10) === today).reduce((s, p) => s + Number(p.amount), 0),
            pendingFinesAmount,
            pendingFinesCount: fines.length,
            pendingPayments: pendingFinesAmount + pays.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0),
        });
        setRecentRegs(reqs.slice(0, 5));
        setRecentCirc(circs.slice(0, 5));
        setTodayCheckIns(atts.slice(0, 5));
        setExpiringMems(expiring.slice(0, 5));
        setRecentPays(pays.slice(0, 5));
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const seatBreakdown = [
        { name: "Available Seats", value: stats.availableSeats, color: "#0B3D33" },
        { name: "Occupied Seats", value: stats.occupiedSeats, color: "#A8DCD5" },
        { name: "Booked / Reserved", value: Math.max(0, stats.totalSeats - stats.availableSeats - stats.occupiedSeats), color: "#CBD5E1" },
    ].filter((entry) => entry.value > 0);
    const inventoryData = [
        { status: "Available", count: stats.availableBooks, color: "#003F3D" },
        { status: "Issued", count: stats.booksIssued, color: "#005F5B" },
        { status: "Overdue", count: stats.overdueBooks, color: "#B8574D" },
    ];
    const operationsData = [
        { metric: "Active Students", value: stats.activeStudents, color: "#0B3D33" },
        { metric: "Today Issues", value: stats.todayIssues, color: "#005F5B" },
        { metric: "Attendance", value: stats.todayAttendance, color: "#6FB69A" },
        { metric: "Pending Req", value: stats.pendingRequests, color: "#A8DCD5" },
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
      <DashboardWelcome title="Dashboard" detail={ctx?.branches?.find((branch) => branch.id === branchId)?.name ?? ""} detailVariant="pill" actions={<><Link href="/staff/students" className="rounded-xl bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#004A47]">Register Student</Link><Link href="/staff/books" className="rounded-xl border border-[#E5EEEE] bg-white px-4 py-2 text-xs font-semibold text-[#101828] transition hover:border-[#A8DCD5] hover:text-[#005F5B]">Issue / Return</Link></>} />

      {loading ? (<LoadingState label="Loading branch metrics..."/>) : (<>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardKpiCard title="Active Students" value={stats.activeStudents} subtitle={`${stats.todayRegistered} new registrations today`} icon={GraduationCap} tone="teal" />
            <DashboardKpiCard title="Available Books" value={stats.availableBooks} subtitle={`${stats.booksIssued} copies currently issued`} icon={BookOpen} tone="blue" />
            <DashboardKpiCard title="Books Issued Today" value={stats.todayIssues} subtitle={`${stats.overdueBooks} overdue · ${stats.booksDueToday} due today`} icon={BookMarked} tone="mint" />
            <DashboardKpiCard title="Seats Available" value={stats.availableSeats} subtitle={`${availableSeatPercentage}% of ${stats.totalSeats} seats free`} icon={Armchair} tone="amber" />
            <DashboardKpiCard title="Lockers Available" value={stats.availableLockers} subtitle={`Out of ${stats.totalLockers} lockers`} icon={Lock} tone="blue" />
            <DashboardKpiCard title="Expiring Memberships" value={stats.expiringMemberships} subtitle="Expiring within 7 days" icon={CreditCard} tone="amber" />
            <DashboardKpiCard title="Overdue Books" value={stats.overdueBooks} subtitle="Past due date" icon={AlertTriangle} tone="rose" />
            <DashboardKpiCard title="Pending Fines / Today's" value={`₹${stats.pendingFinesAmount.toLocaleString("en-IN")}`} subtitle={`${stats.pendingFinesCount} unpaid · Today's: ₹${stats.todayCollection.toLocaleString("en-IN")}`} icon={IndianRupee} tone="amber" />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <div className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] xl:col-span-3">
              <div className="mb-3 flex items-center justify-between"><div><h2 className="text-[16px] font-bold text-[#101828] dark:text-white">Operations</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Today’s activity and requests</p></div><Link href="/staff/reports" className="text-xs font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]">View Details →</Link></div>
              <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={operationsData} barSize={34}><CartesianGrid strokeDasharray="3 3" stroke="#EDF4F4" vertical={false}/><XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5EEEE" }}/><Bar dataKey="value" name="Count" radius={[7, 7, 0, 0]}>{operationsData.map((entry) => <Cell key={entry.metric} fill={entry.color}/>)}</Bar></BarChart></ResponsiveContainer></div>
            </div>
            <div className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] xl:col-span-2">
              <div className="mb-3"><h2 className="text-[16px] font-bold text-[#101828] dark:text-white">Seat Occupancy</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Live study hall distribution</p></div>
              <div className="relative h-52">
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
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 text-center">
                  <p className="text-xl font-bold leading-none text-[#0B3D32]">{stats.totalSeats}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">Total Seats</p>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-[10px] leading-tight text-[#64748B]">
                {seatBreakdown.map((entry) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: entry.color }} />
                    {entry.name}
                  </span>
                ))}
              </div>
            </div>

                      </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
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

            <div className="hidden">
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

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[#0F172A]">Capacity & Usage</h2>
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
                        <stop offset="0%" stopColor="#0B3D32" stopOpacity={0.15}/>
                        <stop offset="100%" stopColor="#0B3D32" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Line type="monotone" dataKey="students" name="Students" stroke="#0F5144" strokeWidth={2.5} dot={{ r: 4, fill: "#0F5144", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#0F5144" }}/>
                    <Area type="monotone" dataKey="seats" name="Seats" stroke="#0B3D32" strokeWidth={2.5} fill="url(#capacity-seat-gradient)" dot={{ r: 4, fill: "#0B3D32", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#0B3D32" }}/>
                    <Line type="monotone" dataKey="attendance" name="Attendance" stroke="#6FB69A" strokeWidth={2.5} dot={{ r: 4, fill: "#6FB69A", stroke: "#FFFFFF", strokeWidth: 1.5 }} activeDot={{ r: 6, fill: "#6FB69A" }}/>
                    <Legend verticalAlign="bottom" align="center" layout="horizontal" height={28} iconType="circle" wrapperStyle={{ color: "#64748B", fontSize: 12 }}/>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">Recent Check-Ins</h2><Link href="/staff/attendance" className="text-xs font-semibold text-[#0F5144]">View All →</Link></div>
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

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-3">{[["Register Student", "/staff/students", UserPlus, "bg-[#E5F2ED]"], ["Issue / Return", "/staff/books", BookOpen, "bg-[#EAF1FA]"], ["Check In / Out", "/staff/attendance", UserCheck, "bg-[#FBF2DF]"], ["Collect Payment", "/staff/payments", IndianRupee, "bg-[#F0ECF8]"]].map(([label, href, Icon, tone]) => <Link key={href} href={href} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-[#E5EEEE] bg-[#F8FBFB] p-3 text-center text-xs font-semibold text-[#101828] transition hover:-translate-y-0.5 hover:border-[#A8DCD5] hover:bg-white hover:shadow-sm"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone} text-[#0B3D33]`}><Icon className="h-5 w-5"/></span><span>{label}</span></Link>)}</div>
              <div className="mt-4 rounded-xl bg-[#F4F8F6] p-3 text-xs text-slate-600"><span className="font-semibold text-[#0B3D32]">Today’s collection</span><span className="float-right font-bold">₹{stats.todayCollection.toLocaleString("en-IN")}</span></div>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">Book Transactions</h2><Link href="/staff/books" className="text-xs font-semibold text-[#0F5144]">View All →</Link></div>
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

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Registrations & Membership Alerts</h2>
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

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_8px_30px_rgba(15,45,39,0.04)]">
              <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">Recent Payments</h2><Link href="/staff/payments" className="text-xs font-semibold text-[#0F5144]">View All →</Link></div>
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
