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
import { StatusBadge, LoadingState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";
import DashboardWelcome from "@/components/DashboardWelcome";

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
      <DashboardWelcome
        greeting={`Good morning, ${ctx?.fullName ?? "student"}!`}
        title="Your library, at a glance"
        subtitle="Keep your study routine on track and stay up to date with your library account."
        detail={`${ctx?.enrollmentNo ?? "Student account"} · ${ctx?.branch?.name ?? "Sahyadri Library"} · ${ctx?.batch?.name ?? "General batch"}`}
        actions={<>
          <Link href="/student/attendance" className="rounded-xl bg-[#0B3D32] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0F5144]">Check in / out</Link>
          <Link href="/student/seat-booking" className="rounded-xl border border-[#CFE2D9] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0B3D32] transition hover:bg-emerald-50">Book a seat</Link>
          <StatusBadge status={ctx?.status ?? "pending"} />
        </>}
      />

      {loading ? <LoadingState label="Loading your student dashboard..." /> : <>
        {pendingFines > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span><strong>Pending fines:</strong> ₹{pendingFines.toLocaleString("en-IN")} · Contact branch staff to pay.</span><Link href="/student/payments" className="font-semibold underline underline-offset-2">View payments</Link></div>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardKpiCard title="Membership" value={membership?.membership_plans?.name ?? "No plan"} subtitle={membership ? `Expires ${membership.end_date} · ${membership.status}` : "View available plans"} icon={CreditCard} tone="teal" />
          <DashboardKpiCard title="Assigned Seat" value={seatAlloc?.seats?.seat_number ?? "Unassigned"} subtitle={seatAlloc?.seats?.study_halls?.name ?? "Browse study halls"} icon={Armchair} tone="mint" />
          <DashboardKpiCard title="Today's Attendance" value={todayAtt ? (todayAtt.status === "checked_in" ? "Checked in" : "Checked out") : "Not checked in"} subtitle={`${totalHours} study hours recorded`} icon={UserCheck} tone="blue" />
          <DashboardKpiCard title="Books on Loan" value={issuedBooks.length} subtitle="Currently issued to you" icon={BookOpen} tone="amber" />
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5 xl:col-span-3">
            <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-900">Study Hours Trend</h2><p className="mt-1 text-xs text-slate-500">Your most recent attendance sessions</p></div><span className="rounded-full bg-[#E5F2ED] px-3 py-1 text-xs font-semibold text-[#0B3D32]">{totalHours} hrs total</span></div>
            <div className="h-56 sm:h-64">{studyChart.length === 0 ? <div className="flex h-full items-center justify-center text-xs text-slate-400">No attendance sessions logged yet.</div> : <ResponsiveContainer width="100%" height="100%"><LineChart data={studyChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E7EEEB" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: "#71817B" }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: "#71817B" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2ECE7", boxShadow: "0 8px 24px rgba(12,54,42,0.08)" }} /><Line type="monotone" dataKey="hours" name="Study hours" stroke="#0B3D32" strokeWidth={2.5} dot={{ r: 4, fill: "#6FB69A" }} activeDot={{ r: 6, fill: "#0B3D32" }} />
            </LineChart></ResponsiveContainer>}</div>
          </article>

          <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5 xl:col-span-2">
            <div className="mb-2"><h2 className="text-sm font-bold text-slate-900">Activity Summary</h2><p className="mt-1 text-xs text-slate-500">A quick look at your library activity</p></div>
            <div className="grid min-h-[230px] grid-cols-[1fr_1fr] items-center gap-1">
              <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: "Study hours", value: Math.max(1, Math.round(totalHours)) }, { name: "Books on loan", value: issuedBooks.length }, { name: "Notifications", value: notifications.length }].filter((entry) => entry.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={3}><Cell fill="#0B3D32" /><Cell fill="#6FB69A" /><Cell fill="#D5B36C" /></Pie><Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2ECE7" }} /></PieChart></ResponsiveContainer></div>
              <div className="space-y-3 text-[11px]">{[["Study hours", `${totalHours} hrs`, "bg-[#0B3D32]"], ["Books on loan", issuedBooks.length, "bg-[#6FB69A]"], ["Notifications", notifications.length, "bg-[#D5B36C]"]].map(([label, value, color]) => <div key={label} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} /><span className="min-w-0 flex-1 text-slate-500">{label}</span><strong className="text-slate-800">{value}</strong></div>)}</div>
            </div>
          </article>
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
            <div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Upcoming Book Returns</h2><p className="mt-1 text-xs text-slate-500">Keep an eye on your due dates</p></div><Link href="/student/issued-books" className="text-xs font-semibold text-[#0F5144] hover:underline">View all</Link></div>
            <div className="divide-y divide-slate-100 text-xs">{issuedBooks.length === 0 ? <p className="py-7 text-center text-xs text-slate-400">No books currently issued.</p> : issuedBooks.slice(0, 4).map((book) => <div key={book.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{book.book_copies?.books?.title}</p><p className="mt-1 text-[10px] text-slate-500">Barcode: {book.book_copies?.barcode}</p></div><div className="shrink-0 text-right"><p className="font-semibold text-amber-700">Due {book.due_date}</p><StatusBadge status={book.status} /></div></div>)}</div>
          </article>

          <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
            <div className="mb-3"><h2 className="text-sm font-bold text-slate-900">Quick Actions</h2><p className="mt-1 text-xs text-slate-500">Get to your next task</p></div>
            <div className="grid grid-cols-2 gap-2.5">{[["Check In / Out", "/student/attendance", UserCheck, "bg-[#E5F2ED]"], ["Book a Seat", "/student/seat-booking", Armchair, "bg-[#EAF1FA]"], ["Study Materials", "/student/study-materials", BookOpen, "bg-[#FBF2DF]"], ["Mock Tests", "/student/mock-tests", GraduationCap, "bg-[#F0ECF8]"]].map(([label, href, Icon, tone]) => <Link key={href} href={href} className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border border-transparent bg-slate-50/70 p-3 text-center transition hover:border-[#D4E5DD] hover:bg-emerald-50"><span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone} text-[#0B3D32]`}><Icon className="h-5 w-5" /></span><span className="text-[11px] font-semibold text-slate-700">{label}</span></Link>)}</div>
          </article>

          <article className="rounded-2xl border border-[#E6ECEA] bg-white p-4 shadow-[0_5px_18px_rgba(14,51,43,0.045)] sm:p-5">
            <div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Recent Updates</h2><p className="mt-1 text-xs text-slate-500">Payments and announcements</p></div><Link href="/student/notifications" className="text-xs font-semibold text-[#0F5144] hover:underline">View all</Link></div>
            <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto">{recentPayments.slice(0, 3).map((payment) => <div key={payment.id} className="flex items-center justify-between gap-2 py-2.5 text-xs"><div className="min-w-0"><p className="truncate font-semibold capitalize text-slate-800">{payment.payment_for.replace("_", " ")}</p><p className="mt-0.5 text-[10px] text-slate-500">{payment.paid_at?.slice(0, 10)} · {payment.payment_methods?.name}</p></div><strong className="shrink-0 text-[#0F5144]">₹{Number(payment.amount).toLocaleString("en-IN")}</strong></div>)}{notifications.slice(0, 3).map((notice) => <div key={notice.id} className="py-2.5"><p className="text-xs font-semibold text-slate-800">{notice.title}</p><p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-500">{notice.message}</p></div>)}{!recentPayments.length && !notifications.length && <p className="py-6 text-center text-xs text-slate-400">No recent updates.</p>}</div>
          </article>
        </section>
      </>}
    </div>
  );
}
