"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus, GraduationCap, Clock, BookOpen, BookMarked, AlertTriangle, BookCheck, Armchair, UserCheck, IndianRupee, CreditCard, CheckCircle2, } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { PageHeader, StatCard, StatusBadge, LoadingState } from "@/components/ui";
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
    return (<div className="space-y-6">
      <PageHeader title="Librarian Branch Dashboard" description="Real-time daily operations for your assigned branch" actions={<div className="flex flex-wrap gap-2">
            <Link href="/staff/students" className="rounded-lg bg-[#08645B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#064e49]">
              + Register Student
            </Link>
            <Link href="/staff/books" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              Issue / Return Book
            </Link>
            <Link href="/staff/attendance" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Check-In / Out
            </Link>
            <Link href="/staff/payments" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Collect Payment
            </Link>
          </div>}/>

      {loading ? (<LoadingState label="Loading branch metrics..."/>) : (<>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Today's Registrations" value={stats.todayRegistered} icon={UserPlus} color="blue"/>
            <StatCard title="Active Students" value={stats.activeStudents} icon={GraduationCap} color="emerald"/>
            <StatCard title="Pending Requests" value={stats.pendingRequests} icon={Clock} color="amber"/>
            <StatCard title="Today's Book Issues" value={stats.todayIssues} icon={BookMarked} color="indigo"/>
            <StatCard title="Overdue Books" value={stats.overdueBooks} icon={AlertTriangle} color="rose"/>
            <StatCard title="Available Books" value={stats.availableBooks} icon={BookCheck} color="emerald"/>
            <StatCard title="Available Seats" value={stats.availableSeats} icon={CheckCircle2} color="emerald"/>
            <StatCard title="Today's Attendance" value={stats.todayAttendance} icon={UserCheck} color="blue"/>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Donut Pie Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Seat Occupancy Breakdown (Pie Chart)</h2>
                <p className="text-xs text-slate-500">Live study hall seat distribution</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Available Seats", value: stats.availableSeats },
                        { name: "Occupied Seats", value: stats.occupiedSeats },
                        { name: "Booked / Reserved", value: Math.max(0, stats.totalSeats - stats.availableSeats - stats.occupiedSeats) },
                      ].filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      <Cell fill="#08645B" stroke="#fff" strokeWidth={2} />
                      <Cell fill="#334155" stroke="#fff" strokeWidth={2} />
                      <Cell fill="#D6A84F" stroke="#fff" strokeWidth={2} />
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }}/>
                    <Legend wrapperStyle={{ fontSize: 12 }}/>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Horizontal Bar Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Book Inventory Status (Bar Chart)</h2>
                <p className="text-xs text-slate-500">Available, issued, and overdue copies</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { status: "Available", count: stats.availableBooks },
                      { status: "Issued", count: stats.booksIssued },
                      { status: "Overdue", count: stats.overdueBooks },
                    ]}
                    layout="vertical"
                    barSize={20}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false}/>
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <YAxis type="category" dataKey="status" width={75} tick={{ fontSize: 12, fill: "#1f2937" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }}/>
                    <Bar dataKey="count" name="Copies" fill="#08645B" radius={[0, 6, 6, 0]}/>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Column Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Daily Operations Summary (Column Chart)</h2>
                <p className="text-xs text-slate-500">Today&apos;s branch activity overview</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { metric: "Active Students", value: stats.activeStudents },
                      { metric: "Today Issues", value: stats.todayIssues },
                      { metric: "Attendance", value: stats.todayAttendance },
                      { metric: "Pending Req", value: stats.pendingRequests },
                    ]}
                    barSize={32}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false}/>
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }}/>
                    <Bar dataKey="value" name="Count" fill="#08645B" radius={[6, 6, 0, 0]}/>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Line Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-slate-900">Branch Capacity & Usage (Line Chart)</h2>
                <p className="text-xs text-slate-500">Students, seats, and today&apos;s attendance</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={[
                      { stage: "Students", value: stats.activeStudents },
                      { stage: "Total Seats", value: stats.totalSeats },
                      { stage: "Avail Seats", value: stats.availableSeats },
                      { stage: "Occupied", value: stats.occupiedSeats },
                      { stage: "Attendance", value: stats.todayAttendance },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9"/>
                    <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false}/>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }}/>
                    <Line type="monotone" dataKey="value" name="Count" stroke="#08645B" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }}/>
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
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
