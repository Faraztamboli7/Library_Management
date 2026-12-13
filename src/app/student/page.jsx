"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Armchair,
  UserCheck,
  Clock,
  BookOpen,
  IndianRupee,
  Bell,
  ArrowRight,
  GraduationCap,
} from "lucide-react";
import { ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { StatCard, StatusBadge, LoadingState } from "@/components/ui";

export default function StudentDashboardPage() {
  const { ctx } = useStudentContext();
  const [loading, setLoading] = useState(true);
  const [membership, setMembership] = useState(null);
  const [seatAlloc, setSeatAlloc] = useState(null);
  const [todayAtt, setTodayAtt] = useState(null);
  const [totalHours, setTotalHours] = useState(0);
  const [issuedBooks, setIssuedBooks] = useState([]);
  const [pendingFines, setPendingFines] = useState(0);
  const [recentPayments, setRecentPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [studyChart, setStudyChart] = useState([]);

  const loadDashboard = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);

    const [memRes, seatRes, attRes, circRes, fineRes, payRes, notifRes] = await Promise.all([
      supabase
        .from("memberships")
        .select("*, membership_plans(name)")
        .eq("student_id", ctx.studentId)
        .order("end_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("seat_allocations")
        .select("*, seats(seat_number, study_halls(name))")
        .eq("student_id", ctx.studentId)
        .in("status", ["booked", "active"])
        .gte("end_date", today)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("student_attendance")
        .select("*")
        .eq("student_id", ctx.studentId)
        .order("attendance_date", { ascending: false })
        .limit(30),
      supabase
        .from("book_circulations")
        .select("*, book_copies(barcode, books(title))")
        .eq("student_id", ctx.studentId)
        .in("status", ["issued", "overdue"])
        .order("due_date"),
      supabase
        .from("book_fines")
        .select("amount")
        .eq("student_id", ctx.studentId)
        .eq("status", "unpaid"),
      supabase
        .from("payments")
        .select("*, payment_methods(name)")
        .eq("student_id", ctx.studentId)
        .order("paid_at", { ascending: false })
        .limit(5),
      supabase
        .from("notifications")
        .select("*")
        .or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`)
        .order("published_at", { ascending: false })
        .limit(5),
    ]);

    const atts = attRes.data ?? [];
    const todayRecord = atts.find((a) => a.attendance_date === today) ?? null;
    const hrs = atts.reduce((sum, a) => {
      if (!a.check_out_at) return sum;
      return sum + (new Date(a.check_out_at).getTime() - new Date(a.check_in_at).getTime()) / 3600000;
    }, 0);

    const chart = atts
      .slice(0, 7)
      .reverse()
      .map((a) => ({
        date: a.attendance_date.slice(5),
        hours: a.check_out_at
          ? Number(((new Date(a.check_out_at).getTime() - new Date(a.check_in_at).getTime()) / 3600000).toFixed(1))
          : 1,
      }));

    setMembership(memRes.data ?? null);
    setSeatAlloc(seatRes.data ?? null);
    setTodayAtt(todayRecord);
    setTotalHours(Number(hrs.toFixed(1)));
    setIssuedBooks(circRes.data ?? []);
    setPendingFines((fineRes.data ?? []).reduce((s, f) => s + Number(f.amount), 0));
    setRecentPayments(payRes.data ?? []);
    setNotifications(notifRes.data ?? []);
    setStudyChart(chart);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <LoadingState label="Loading your student dashboard..." />;

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#233044] text-base font-bold text-white">
            {ctx?.fullName?.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-800">Welcome back, {ctx?.fullName}!</h2>
              <StatusBadge status={ctx?.status ?? "pending"} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
              <span className="rounded-full bg-gray-100 px-2.5 py-1">ID: {ctx?.enrollmentNo}</span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1">{ctx?.branch?.name}</span>
              <span className="rounded-full bg-gray-100 px-2.5 py-1">Batch: {ctx?.batch?.name ?? "General"}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/student/attendance" className="rounded-lg bg-[#1E293B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
            Check In / Out
          </Link>
          <Link href="/student/seat-booking" className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-gray-50">
            Book Seat
          </Link>
          <Link href="/student/mock-tests" className="rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-gray-50">
            Mock Tests
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Membership Plan"
          value={membership ? membership.membership_plans?.name : "None"}
          subtitle={membership ? `Expires: ${membership.end_date} (${membership.status})` : "Activate a plan"}
          icon={CreditCard}
          color="indigo"
        />
        <StatCard
          title="Assigned Seat"
          value={seatAlloc ? seatAlloc.seats?.seat_number : "Unassigned"}
          subtitle={seatAlloc ? seatAlloc.seats?.study_halls?.name : "Book a study hall seat"}
          icon={Armchair}
          color="emerald"
        />
        <StatCard
          title="Today's Attendance"
          value={todayAtt ? (todayAtt.status === "checked_in" ? "Checked In" : "Checked Out") : "Not Checked In"}
          subtitle={`Total Study: ${totalHours} hrs`}
          icon={UserCheck}
          color="blue"
        />
        <StatCard
          title="Issued Books"
          value={issuedBooks.length}
          subtitle="Currently issued"
          icon={BookOpen}
          color="amber"
        />
        <StatCard
          title="Pending Fines"
          value={`₹${pendingFines}`}
          subtitle={pendingFines > 0 ? "Payment required" : "No pending fines"}
          icon={IndianRupee}
          color={pendingFines > 0 ? "rose" : "emerald"}
        />
        <StatCard
          title="Study Hours"
          value={`${totalHours} hrs`}
          subtitle="Recorded recently"
          icon={Clock}
          color="indigo"
        />
        <StatCard
          title="Recent Payments"
          value={recentPayments.length}
          subtitle="Latest transactions"
          icon={IndianRupee}
          color="emerald"
        />
        <StatCard
          title="Notifications"
          value={notifications.length}
          subtitle="Latest updates"
          icon={Bell}
          color="blue"
        />
      </div>

      {/* Charts + Upcoming Book Returns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Clock className="h-4 w-4 text-indigo-600" /> Study Hours Trend (Line Chart)
          </h2>
          <div className="h-56">
            {studyChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No attendance sessions logged yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={studyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }} />
                  <Line type="monotone" dataKey="hours" name="Study Hours" stroke="#01526D" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Activity Summary (Pie Chart)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: "Study Hours", value: Math.max(1, Math.round(totalHours)) },
                    { name: "Issued Books", value: issuedBooks.length },
                    { name: "Notifications", value: notifications.length },
                  ].filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="46%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  <Cell fill="#01526D" />
                  <Cell fill="#f59e0b" />
                  <Cell fill="#10b981" />
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Upcoming Book Returns</h2>
            <Link href="/student/issued-books" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">
              View All <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {issuedBooks.length === 0 ? (
              <p className="py-8 text-center text-slate-400">No books currently issued.</p>
            ) : (
              issuedBooks.map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-slate-800">{b.book_copies?.books?.title}</p>
                    <p className="text-slate-500">Barcode: {b.book_copies?.barcode}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-amber-700">Due: {b.due_date}</p>
                    <StatusBadge status={b.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Payments + Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <Link href="/student/payments" className="text-xs font-medium text-indigo-600 hover:underline">Payments →</Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {recentPayments.length === 0 ? (
              <p className="py-6 text-center text-slate-400">No payments yet.</p>
            ) : (
              recentPayments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold capitalize text-slate-800">{p.payment_for.replace("_", " ")}</p>
                    <p className="text-slate-500">{p.paid_at?.slice(0, 10)} · {p.payment_methods?.name}</p>
                  </div>
                  <strong className="text-emerald-700">₹{Number(p.amount).toLocaleString("en-IN")}</strong>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Bell className="h-4 w-4 text-indigo-600" /> Recent Announcements
            </h2>
            <Link href="/student/notifications" className="text-xs font-medium text-indigo-600 hover:underline">All →</Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-slate-400">No announcements.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="py-2.5">
                  <p className="font-semibold text-slate-800">{n.title}</p>
                  <p className="line-clamp-2 text-slate-500">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
