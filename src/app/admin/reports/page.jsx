"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Download, Building2, GraduationCap, UserCheck, BookMarked } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { exportToCSV, exportToExcel, exportAnalyticsPDF, exportCombinedCSV, exportCompleteExcel } from "@/lib/export";
import { PageHeader, LoadingState, StyledDropdown } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";

const REPORT_OPTIONS = [
  { id: "complete_analytics", label: "Complete Analytics" },
  { id: "branch_summary", label: "Branch-Wise Summary" },
  { id: "students", label: "Enrolled Students" },
  { id: "attendance", label: "Attendance Logs" },
  { id: "borrowed_books", label: "Borrowed Book Records" },
  { id: "memberships", label: "Memberships" },
  { id: "finance", label: "Income, Expenses & P&L" },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState("complete_analytics");
  const [branchFilter, setBranchFilter] = useState("all");
  const [branches, setBranches] = useState([]);
  const [branchAnalytics, setBranchAnalytics] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [branchFinance, setBranchFinance] = useState([]);
  const [resourcePie, setResourcePie] = useState([]);
  const [trendLine, setTrendLine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [completeSections, setCompleteSections] = useState([]);

  const loadAnalytics = useCallback(async () => {
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const [brRes, stuRes, attRes, circRes, payRes, expRes, seatRes, copyRes] = await Promise.all([
      supabase.from("branches").select("id, code, name, city, is_active").is("deleted_at", null).order("code"),
      supabase.from("students").select("id, branch_id, status").is("deleted_at", null),
      supabase.from("student_attendance").select("id, branch_id, attendance_date, status"),
      supabase.from("book_circulations").select("id, branch_id, status"),
      supabase.from("payments").select("branch_id, amount, paid_at, status").eq("status", "completed"),
      supabase.from("expenses").select("branch_id, amount"),
      supabase.from("seats").select("branch_id, current_status").is("deleted_at", null),
      supabase.from("book_copies").select("branch_id, availability_status").is("deleted_at", null),
    ]);

    const branchList = brRes.data ?? [];
    const students = stuRes.data ?? [];
    const attendance = attRes.data ?? [];
    const circulations = circRes.data ?? [];
    const payments = payRes.data ?? [];
    const expenses = expRes.data ?? [];
    const seats = seatRes.data ?? [];
    const copies = copyRes.data ?? [];

    setBranches(branchList);

    const perBranch = branchList.map((b) => {
      const bStudents = students.filter((s) => s.branch_id === b.id);
      const enrolledStudents = bStudents.filter((s) => s.status === "approved").length;
      const bAtt = attendance.filter((a) => a.branch_id === b.id);
      const todayAtt = bAtt.filter((a) => a.attendance_date === today).length;
      const bCirc = circulations.filter((c) => c.branch_id === b.id);
      const activeBorrowed = bCirc.filter((c) => c.status === "issued" || c.status === "overdue").length;
      const bSeats = seats.filter((s) => s.branch_id === b.id);
      const bCopies = copies.filter((c) => c.branch_id === b.id);
      const income = payments.filter((p) => p.branch_id === b.id).reduce((sum, p) => sum + Number(p.amount), 0);
      const expenseTotal = expenses.filter((e) => e.branch_id === b.id).reduce((sum, e) => sum + Number(e.amount), 0);

      return {
        id: b.id,
        code: b.code,
        name: b.name,
        city: b.city ?? "—",
        isActive: b.is_active,
        enrolledStudents,
        totalStudents: bStudents.length,
        attendanceLogs: bAtt.length,
        todayAttendance: todayAtt,
        borrowedTotal: bCirc.length,
        activeBorrowed,
        totalSeats: bSeats.length,
        totalBooks: bCopies.length,
        income,
        expenses: expenseTotal,
      };
    });

    setBranchAnalytics(perBranch);

    const filteredBranches = perBranch.filter((b) => branchFilter === "all" || b.id === branchFilter);
    setBranchFinance(
      filteredBranches.map((b) => ({
        name: b.code,
        income: b.income,
        expenses: b.expenses,
      }))
    );

    const filteredSeats = branchFilter === "all" ? seats : seats.filter((seat) => seat.branch_id === branchFilter);
    const filteredCopies = branchFilter === "all" ? copies : copies.filter((copy) => copy.branch_id === branchFilter);
    setResourcePie(
      [
        { name: "Avail Seats", value: filteredSeats.filter((s) => s.current_status === "available").length },
        { name: "Occupied Seats", value: filteredSeats.filter((s) => s.current_status === "occupied").length },
        { name: "Avail Books", value: filteredCopies.filter((c) => c.availability_status === "available").length },
        { name: "Issued Books", value: filteredCopies.filter((c) => c.availability_status === "issued").length },
      ].filter((d) => d.value > 0)
    );

    const byDate = {};
    payments
      .filter((payment) => branchFilter === "all" || payment.branch_id === branchFilter)
      .forEach((p) => {
      const d = (p.paid_at || "").slice(5, 10);
      if (!d) return;
      byDate[d] = (byDate[d] || 0) + Number(p.amount || 0);
      });
    setTrendLine(Object.entries(byDate).map(([date, amount]) => ({ date, amount })).slice(-8));
  }, [branchFilter]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    if (reportType === "complete_analytics") {
      const filteredAnalytics = branchAnalytics.filter((b) => branchFilter === "all" || b.id === branchFilter);
      const applyBranch = (query) => branchFilter === "all" ? query : query.eq("branch_id", branchFilter);
      const [studentsRes, attendanceRes, borrowedRes, membershipsRes] = await Promise.all([
        applyBranch(supabase.from("students").select("branch_id, enrollment_no, target_exam, status, branches(code, name), batches(name), users(full_name, phone)").is("deleted_at", null).order("created_at", { ascending: false })),
        applyBranch(supabase.from("student_attendance").select("branch_id, attendance_date, status, check_in_method, branches(code), students(enrollment_no, users(full_name)), seats(seat_number)").order("attendance_date", { ascending: false }).limit(150)),
        applyBranch(supabase.from("book_circulations").select("branch_id, issued_at, due_date, returned_at, status, circulation_type, branches(code), students(enrollment_no, users(full_name)), book_copies(barcode, books(title))").order("issued_at", { ascending: false }).limit(150)),
        applyBranch(supabase.from("memberships").select("branch_id, start_date, end_date, status, branches(code), students(users(full_name)), membership_plans(name, price)")),
      ]);

      const branchHeaders = ["Branch Code", "Branch Name", "City", "Enrolled Students", "Attendance Logs", "Borrowed Books (Active / Total)", "Seats", "Revenue (INR)"];
      const branchRows = filteredAnalytics.map((b) => [b.code, b.name, b.city, b.enrolledStudents, `${b.attendanceLogs} (${b.todayAttendance} today)`, `${b.activeBorrowed} / ${b.borrowedTotal}`, b.totalSeats, b.income]);
      const studentHeaders = ["Branch", "Enrollment No", "Student Name", "Phone", "Batch", "Exam", "Status"];
      const studentRows = (studentsRes.data ?? []).map((s) => [s.branches?.code ?? "", s.enrollment_no, s.users?.full_name ?? "", s.users?.phone ?? "", s.batches?.name ?? "—", s.target_exam, s.status]);
      const attendanceHeaders = ["Date", "Branch", "Student", "Enrollment ID", "Seat", "Method", "Status"];
      const attendanceRows = (attendanceRes.data ?? []).map((a) => [a.attendance_date, a.branches?.code ?? "", a.students?.users?.full_name ?? "", a.students?.enrollment_no ?? "—", a.seats?.seat_number ?? "—", a.check_in_method, a.status]);
      const borrowedHeaders = ["Branch", "Book Title", "Barcode", "Student", "Issued Date", "Due Date", "Status"];
      const borrowedRows = (borrowedRes.data ?? []).map((c) => [c.branches?.code ?? "", c.book_copies?.books?.title ?? "—", c.book_copies?.barcode ?? "—", c.students?.users?.full_name ?? "—", (c.issued_at || "").slice(0, 10), c.due_date, c.status]);
      const membershipHeaders = ["Branch", "Student", "Plan", "Fee (INR)", "Start", "End", "Status"];
      const membershipRows = (membershipsRes.data ?? []).map((m) => [m.branches?.code ?? "", m.students?.users?.full_name ?? "", m.membership_plans?.name ?? "", Number(m.membership_plans?.price ?? 0), m.start_date, m.end_date, m.status]);
      const financeHeaders = ["Branch Code", "Branch Name", "Total Income (INR)", "Total Expenses (INR)", "Net Profit (INR)"];
      const financeRows = filteredAnalytics.map((b) => [b.code, b.name, b.income, b.expenses, b.income - b.expenses]);
      setCompleteSections([
        { title: "Branch-Wise Summary", headers: branchHeaders, rows: branchRows },
        { title: "Enrolled Students", headers: studentHeaders, rows: studentRows },
        { title: "Attendance Logs", headers: attendanceHeaders, rows: attendanceRows },
        { title: "Borrowed Book Records", headers: borrowedHeaders, rows: borrowedRows },
        { title: "Memberships", headers: membershipHeaders, rows: membershipRows },
        { title: "Income, Expenses & P&L", headers: financeHeaders, rows: financeRows },
      ]);
      setHeaders(branchHeaders);
      setRows(branchRows);
      setLoading(false);
      return;
    }

    if (reportType === "branch_summary") {
      const filtered = branchAnalytics.filter((b) => branchFilter === "all" || b.id === branchFilter);
      setHeaders([
        "Branch Code",
        "Branch Name",
        "City",
        "Enrolled Students",
        "Attendance Logs",
        "Borrowed Books (Active / Total)",
        "Seats",
        "Revenue (INR)",
      ]);
      setRows(
        filtered.map((b) => [
          b.code,
          b.name,
          b.city,
          b.enrolledStudents,
          `${b.attendanceLogs} (${b.todayAttendance} today)`,
          `${b.activeBorrowed} / ${b.borrowedTotal}`,
          b.totalSeats,
          b.income,
        ])
      );
      setLoading(false);
      return;
    }

    if (reportType === "students") {
      let query = supabase
        .from("students")
        .select("branch_id, enrollment_no, target_exam, status, branches(code, name), batches(name), users(full_name, phone)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (branchFilter !== "all") query = query.eq("branch_id", branchFilter);
      const { data } = await query;
      setHeaders(["Branch", "Enrollment No", "Student Name", "Phone", "Batch", "Exam", "Status"]);
      setRows(
        (data ?? []).map((s) => [
          s.branches?.code ?? "",
          s.enrollment_no,
          s.users?.full_name ?? "",
          s.users?.phone ?? "",
          s.batches?.name ?? "—",
          s.target_exam,
          s.status,
        ])
      );
    } else if (reportType === "attendance") {
      let query = supabase
        .from("student_attendance")
        .select("branch_id, attendance_date, status, check_in_method, branches(code), students(enrollment_no, users(full_name)), seats(seat_number)")
        .order("attendance_date", { ascending: false })
        .limit(150);
      if (branchFilter !== "all") query = query.eq("branch_id", branchFilter);
      const { data } = await query;
      setHeaders(["Date", "Branch", "Student", "Enrollment ID", "Seat", "Method", "Status"]);
      setRows(
        (data ?? []).map((a) => [
          a.attendance_date,
          a.branches?.code ?? "",
          a.students?.users?.full_name ?? "",
          a.students?.enrollment_no ?? "—",
          a.seats?.seat_number ?? "—",
          a.check_in_method,
          a.status,
        ])
      );
    } else if (reportType === "borrowed_books") {
      let query = supabase
        .from("book_circulations")
        .select("branch_id, issued_at, due_date, returned_at, status, circulation_type, branches(code), students(enrollment_no, users(full_name)), book_copies(barcode, books(title))")
        .order("issued_at", { ascending: false })
        .limit(150);
      if (branchFilter !== "all") query = query.eq("branch_id", branchFilter);
      const { data } = await query;
      setHeaders(["Branch", "Book Title", "Barcode", "Student", "Issued Date", "Due Date", "Status"]);
      setRows(
        (data ?? []).map((c) => [
          c.branches?.code ?? "",
          c.book_copies?.books?.title ?? "—",
          c.book_copies?.barcode ?? "—",
          c.students?.users?.full_name ?? "—",
          (c.issued_at || "").slice(0, 10),
          c.due_date,
          c.status,
        ])
      );
    } else if (reportType === "memberships") {
      let query = supabase
        .from("memberships")
        .select("branch_id, start_date, end_date, status, branches(code), students(users(full_name)), membership_plans(name, price)");
      if (branchFilter !== "all") query = query.eq("branch_id", branchFilter);
      const { data } = await query;
      setHeaders(["Branch", "Student", "Plan", "Fee (INR)", "Start", "End", "Status"]);
      setRows(
        (data ?? []).map((m) => [
          m.branches?.code ?? "",
          m.students?.users?.full_name ?? "",
          m.membership_plans?.name ?? "",
          Number(m.membership_plans?.price ?? 0),
          m.start_date,
          m.end_date,
          m.status,
        ])
      );
    } else {
      const filtered = branchAnalytics.filter((b) => branchFilter === "all" || b.id === branchFilter);
      setHeaders(["Branch Code", "Branch Name", "Total Income (INR)", "Total Expenses (INR)", "Net Profit (INR)"]);
      setRows(
        filtered.map((b) => [b.code, b.name, b.income, b.expenses, b.income - b.expenses])
      );
    }
    setLoading(false);
  }, [branchAnalytics, branchFilter, reportType]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const activeTitle = REPORT_OPTIONS.find((r) => r.id === reportType)?.label ?? "Report";
  const visibleBranches = branchAnalytics.filter((b) => branchFilter === "all" || b.id === branchFilter);
  const totals = visibleBranches.reduce(
    (acc, b) => ({
      students: acc.students + b.enrolledStudents,
      attendance: acc.attendance + b.attendanceLogs,
      todayAttendance: acc.todayAttendance + b.todayAttendance,
      borrowedActive: acc.borrowedActive + b.activeBorrowed,
      borrowedTotal: acc.borrowedTotal + b.borrowedTotal,
    }),
    { students: 0, attendance: 0, todayAttendance: 0, borrowedActive: 0, borrowedTotal: 0 }
  );

  const pillClass = (selected) =>
    `shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b6b57] ${
      selected
        ? "border-[#0b3d33] bg-[#0b3d33] text-white shadow-sm"
        : "border-[#dce8e4] bg-white text-[#526b65] hover:border-[#a9c9bc] hover:bg-[#f3f8f6] hover:text-[#0b3d33]"
    }`;

  return (
    <div className="reports-management-page space-y-5">
      <PageHeader
        title="Branch-Wise Reports & Analytics"
        subtitle="Comprehensive branch details, enrolled students, attendance logs, and borrowed book records"
        dashboardStyle
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StyledDropdown
              label="Select report"
              value={reportType}
              onChange={setReportType}
              className="w-full sm:w-[230px]"
              options={REPORT_OPTIONS.map((option) => ({ value: option.id, label: option.label }))}
            />
            <button onClick={() => reportType === "complete_analytics" ? exportCombinedCSV(reportType, completeSections) : exportToCSV(reportType, headers, rows)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button onClick={() => reportType === "complete_analytics" ? exportCompleteExcel(reportType, completeSections) : exportToExcel(reportType, activeTitle.slice(0, 28), headers, rows)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0b6b57]" /> Excel
            </button>
            <button onClick={() => exportAnalyticsPDF({
              title: "Branch-Wise Reports & Analytics",
              reportTitle: activeTitle,
              branchName: branchFilter === "all" ? "All Branches" : branches.find((branch) => branch.id === branchFilter)?.name,
              reportingPeriod: "All available data",
              headers,
              rows,
              summary: {
                branches: visibleBranches.length,
                students: totals.students,
                attendance: totals.attendance,
                borrowedActive: totals.borrowedActive,
              },
              branchFinance,
              resourcePie,
              trendLine,
              filename: `${reportType}_${branchFilter === "all" ? "all_branches" : "branch"}`,
              sections: reportType === "complete_analytics" ? completeSections : [],
            })} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b3d33] px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        }
      />

      <section aria-label="Branch filter" className="rounded-2xl border border-[#dce8e4] bg-white p-4 shadow-[0_3px_14px_rgba(27,65,58,0.035)] sm:p-5">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#526b65]">Branches</h2>
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 pt-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button type="button" aria-pressed={branchFilter === "all"} onClick={() => setBranchFilter("all")} className={pillClass(branchFilter === "all")}>
            All Branches <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] ${branchFilter === "all" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>{branches.length}</span>
          </button>
          {branches.map((branch) => (
            <button key={branch.id} type="button" aria-pressed={branchFilter === branch.id} onClick={() => setBranchFilter(branch.id)} className={pillClass(branchFilter === branch.id)}>
              {branch.name}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Library analytics summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardKpiCard title="Branches" value={visibleBranches.length} subtitle="Active scope" icon={Building2} tone="blue" />
        <DashboardKpiCard title="Enrolled Students" value={totals.students} subtitle="Approved students" icon={GraduationCap} tone="teal" />
        <DashboardKpiCard title="Attendance Logs" value={totals.attendance} subtitle={`${totals.todayAttendance} logged today`} icon={UserCheck} tone="mint" />
        <DashboardKpiCard title="Borrowed Books" value={totals.borrowedActive} subtitle={`${totals.borrowedTotal} total circulations`} icon={BookMarked} tone="amber" />
      </section>

      {/* 3 Clean Analytics Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="report-chart-card rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <h2 className="mb-3 text-sm font-semibold text-[#0b3d33]">Branch Revenue vs Expenses</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchFinance} barSize={22}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7efeb" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dce8e4" }} />
                <Bar dataKey="income" name="Income" fill="#0b6b57" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#d29b4a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="report-chart-card rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <h2 className="mb-3 text-sm font-semibold text-[#0b3d33]">Seats & Books Share</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={resourcePie} dataKey="value" nameKey="name" cx="50%" cy="46%" innerRadius={42} outerRadius={68} paddingAngle={3}>
                  <Cell fill="#0b6b57" stroke="#fff" strokeWidth={2} />
                  <Cell fill="#d16b65" stroke="#fff" strokeWidth={2} />
                  <Cell fill="#48a996" stroke="#fff" strokeWidth={2} />
                  <Cell fill="#d29b4a" stroke="#fff" strokeWidth={2} />
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dce8e4" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="report-chart-card rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <h2 className="mb-3 text-sm font-semibold text-[#0b3d33]">Collections Trend (₹)</h2>
          <div className="h-52">
            {trendLine.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No collections data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendLine}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7efeb" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dce8e4" }} />
                  <Line type="monotone" dataKey="amount" name="Collected (₹)" stroke="#0b6b57" strokeWidth={2.5} dot={{ r: 3.5, fill: "#0b6b57" }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Report Data */}
      {loading ? (
        <LoadingState />
      ) : reportType === "complete_analytics" ? (
        <div className="space-y-5">
          {completeSections.map((section) => (
            <section key={section.title} className="overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
              <h2 className="border-b border-[#e8efec] px-5 py-4 text-sm font-semibold text-[#0b3d33]">{section.title}</h2>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                    <tr>{section.headers.map((header) => <th key={header} className="whitespace-nowrap px-4 py-3">{header}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {section.rows.length === 0 ? (
                      <tr><td colSpan={section.headers.length} className="px-4 py-8 text-center text-slate-400">No records found.</td></tr>
                    ) : section.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="hover:bg-slate-50">
                        {row.map((cell, cellIndex) => <td key={cellIndex} className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{String(cell)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="report-table overflow-x-auto rounded-2xl border border-[#dce8e4] bg-white shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className="px-4 py-10 text-center text-slate-400">
                    No records found for this report.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-3 font-medium text-slate-700">{String(cell)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
