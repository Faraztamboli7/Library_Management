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
  const [attendanceActionLoading, setAttendanceActionLoading] = useState(false);
  const [attendanceActionError, setAttendanceActionError] = useState("");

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
    const todayRecord = atts.find((a) => a.attendance_date === today && a.status === "checked_in")
      ?? atts.find((a) => a.attendance_date === today)
      ?? null;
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

  const handleDashboardCheckIn = async () => {
    if (!ctx?.studentId) return;
    setAttendanceActionLoading(true);
    setAttendanceActionError("");
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const [membershipRes, seatRes, activeSessionRes] = await Promise.all([
      supabase
        .from("memberships")
        .select("id")
        .eq("student_id", ctx.studentId)
        .eq("status", "active")
        .gte("end_date", today)
        .limit(1),
      supabase
        .from("seat_allocations")
        .select("seat_id")
        .eq("student_id", ctx.studentId)
        .in("status", ["booked", "active"])
        .gte("end_date", today)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("student_attendance")
        .select("id")
        .eq("student_id", ctx.studentId)
        .eq("status", "checked_in")
        .order("check_in_at", { ascending: false })
        .limit(1),
    ]);
    if ((membershipRes.data ?? []).length === 0) {
      setAttendanceActionError("An active membership is required to check in.");
      setAttendanceActionLoading(false);
      return;
    }
    if ((activeSessionRes.data ?? []).length > 0) {
      setAttendanceActionLoading(false);
      setTodayAtt((current) => current?.status === "checked_in" ? current : { ...current, status: "checked_in", id: activeSessionRes.data[0].id });
      await loadDashboard();
      return;
    }
    const { data: checkedInRecord, error } = await supabase
      .from("student_attendance")
      .insert({
        branch_id: ctx.branchId,
        student_id: ctx.studentId,
        seat_id: seatRes.data?.seat_id ?? null,
        attendance_date: today,
        check_in_method: "manual",
        status: "checked_in",
      })
      .select("id, attendance_date, status")
      .single();
    if (error) {
      setAttendanceActionError(error.message);
      setAttendanceActionLoading(false);
      return;
    }
    if (checkedInRecord) setTodayAtt(checkedInRecord);
    setAttendanceActionLoading(false);
  };

  const handleDashboardCheckOut = async () => {
    if (!todayAtt?.id) return;
    setAttendanceActionLoading(true);
    setAttendanceActionError("");
    const supabase = createClient();
    const { error } = await supabase
      .from("student_attendance")
      .update({ check_out_at: new Date().toISOString(), status: "checked_out" })
      .eq("id", todayAtt.id);
    if (error) {
      setAttendanceActionError(error.message);
      setAttendanceActionLoading(false);
      return;
    }
    setTodayAtt((current) => current ? { ...current, status: "checked_out" } : current);
    setAttendanceActionLoading(false);
  };

  if (loading) return <LoadingState label="Loading your student dashboard..." />;

  return (
    <div className="space-y-5">
      <DashboardWelcome
        title="Student Dashboard"
        subtitle={`Welcome back, ${ctx?.fullName ?? "student"}! Keep your study routine on track.`}
        detail={`${ctx?.enrollmentNo ?? "Student account"} · ${ctx?.branch?.name ?? "Sahyadri Library"} · ${ctx?.batch?.name ?? "General batch"}`}
        actions={<>
          {todayAtt?.status === "checked_in" ? (
            <button type="button" onClick={handleDashboardCheckOut} disabled={attendanceActionLoading} className="rounded-xl bg-[#005F5B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#004A47] disabled:opacity-60">
              {attendanceActionLoading ? "Checking out..." : "Check Out"}
            </button>
          ) : (
            <button type="button" onClick={handleDashboardCheckIn} disabled={attendanceActionLoading} className="rounded-xl bg-[#005F5B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#004A47] disabled:opacity-60">
              {attendanceActionLoading ? "Checking in..." : "Check In"}
            </button>
          )}
          <Link href="/student/seat-booking" className="rounded-xl border border-[#E5EEEE] bg-white px-3.5 py-2 text-xs font-semibold text-[#005F5B] transition hover:bg-[#E6F4F2]">Book a seat</Link>
          <StatusBadge status={ctx?.status ?? "pending"} />
        </>}
      />

      {loading ? <LoadingState label="Loading your student dashboard..." /> : <>
        {attendanceActionError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{attendanceActionError}</div>}
        {pendingFines > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span><strong>Pending fines:</strong> ₹{pendingFines.toLocaleString("en-IN")} · Contact branch staff to pay.</span><Link href="/student/payments" className="font-semibold underline underline-offset-2">View payments</Link></div>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardKpiCard title="Membership" value={membership?.membership_plans?.name ?? "No plan"} subtitle={membership ? `Expires ${membership.end_date} · ${membership.status}` : "View available plans"} icon={CreditCard} tone="teal" valueClassName="line-clamp-2 break-words text-[18px] leading-6" valueWeightClassName="font-medium" />
          <DashboardKpiCard title="Assigned Seat" value={seatAlloc?.seats?.seat_number ?? "Unassigned"} subtitle={seatAlloc?.seats?.study_halls?.name ?? "Browse study halls"} icon={Armchair} tone="mint" valueWeightClassName="font-medium" />
          <DashboardKpiCard title="Today's Attendance" value={todayAtt ? (todayAtt.status === "checked_in" ? "Checked in" : "Checked out") : "Not checked in"} subtitle={`${totalHours} study hours recorded`} icon={UserCheck} tone="blue" valueClassName="line-clamp-2 break-words text-[18px] leading-6" valueWeightClassName="font-medium" />
          <DashboardKpiCard title="Borrowed Books" value={issuedBooks.length} subtitle="Currently issued to you" icon={BookOpen} tone="amber" valueWeightClassName="font-medium" />
        </section>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
          <article className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] xl:col-span-3">
            <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-[16px] font-bold text-[#101828] dark:text-white">Study Hours Trend</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your most recent attendance sessions</p></div><span className="rounded-full bg-[#E6F4F2] px-3 py-1 text-xs font-semibold text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]">{totalHours} hrs total</span></div>
            <div className="h-56 sm:h-64">{studyChart.length === 0 ? <div className="flex h-full items-center justify-center text-xs text-slate-400">No attendance sessions logged yet.</div> : <ResponsiveContainer width="100%" height="100%"><LineChart data={studyChart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EDF4F4" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5EEEE", boxShadow: "0 8px 24px rgba(0,63,61,0.08)" }} /><Line type="monotone" dataKey="hours" name="Study hours" stroke="#005F5B" strokeWidth={2.5} dot={{ r: 4, fill: "#A8DCD5" }} activeDot={{ r: 6, fill: "#005F5B" }} />
            </LineChart></ResponsiveContainer>}</div>
          </article>

          <article className="rounded-[16px] border border-[#E5EEEE] bg-white p-5 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] xl:col-span-2">
            <div className="mb-2"><h2 className="text-[16px] font-bold text-[#101828] dark:text-white">Activity Summary</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">A quick look at your library activity</p></div>
            <div className="grid min-h-[230px] grid-cols-[1fr_1fr] items-center gap-1">
              <div className="h-[220px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: "Study hours", value: Math.max(1, Math.round(totalHours)) }, { name: "Borrowed books", value: issuedBooks.length }, { name: "Notifications", value: notifications.length }].filter((entry) => entry.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={3}><Cell fill="#003F3D" /><Cell fill="#005F5B" /><Cell fill="#A8DCD5" /></Pie><Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E5EEEE" }} /></PieChart></ResponsiveContainer></div>
              <div className="space-y-3 text-[11px]">{[["Study hours", `${totalHours} hrs`, "bg-[#003F3D]"], ["Borrowed books", issuedBooks.length, "bg-[#005F5B]"], ["Notifications", notifications.length, "bg-[#A8DCD5]"]].map(([label, value, color]) => <div key={label} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} /><span className="min-w-0 flex-1 text-slate-500 dark:text-slate-400">{label}</span><strong className="text-[#101828] dark:text-white">{value}</strong></div>)}</div>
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
