"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Download } from "lucide-react";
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
import { exportToCSV, exportToExcel, exportToPDF } from "@/lib/export";
import { PageHeader, LoadingState, StyledDropdown } from "@/components/ui";

const REPORT_OPTIONS = [
  { id: "students", label: "Students & Batches" },
  { id: "memberships", label: "Memberships" },
  { id: "books_seats", label: "Books & Seat Occupancy" },
  { id: "attendance", label: "Student Attendance" },
  { id: "finance", label: "Income, Expenses & P&L" },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState("students");
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [branchFinance, setBranchFinance] = useState([]);
  const [resourcePie, setResourcePie] = useState([]);
  const [trendLine, setTrendLine] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    const supabase = createClient();
    const [brRes, payRes, expRes, seatRes, copyRes] = await Promise.all([
      supabase.from("branches").select("id, code").is("deleted_at", null),
      supabase.from("payments").select("branch_id, amount, paid_at, status").eq("status", "completed"),
      supabase.from("expenses").select("branch_id, amount"),
      supabase.from("seats").select("current_status").is("deleted_at", null),
      supabase.from("book_copies").select("availability_status").is("deleted_at", null),
    ]);

    const branches = brRes.data ?? [];
    const payments = payRes.data ?? [];
    const expenses = expRes.data ?? [];
    const seats = seatRes.data ?? [];
    const copies = copyRes.data ?? [];

    setBranchFinance(
      branches.map((b) => ({
        name: b.code,
        income: payments.filter((p) => p.branch_id === b.id).reduce((s, p) => s + Number(p.amount), 0),
        expenses: expenses.filter((e) => e.branch_id === b.id).reduce((s, e) => s + Number(e.amount), 0),
      }))
    );

    setResourcePie(
      [
        { name: "Avail Seats", value: seats.filter((s) => s.current_status === "available").length },
        { name: "Occupied Seats", value: seats.filter((s) => s.current_status === "occupied").length },
        { name: "Avail Books", value: copies.filter((c) => c.availability_status === "available").length },
        { name: "Issued Books", value: copies.filter((c) => c.availability_status === "issued").length },
      ].filter((d) => d.value > 0)
    );

    const byDate = {};
    payments.forEach((p) => {
      const d = (p.paid_at || "").slice(5, 10);
      if (!d) return;
      byDate[d] = (byDate[d] || 0) + Number(p.amount || 0);
    });
    setTrendLine(Object.entries(byDate).map(([date, amount]) => ({ date, amount })).slice(-8));
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    if (reportType === "students") {
      const { data } = await supabase
        .from("students")
        .select("enrollment_no, target_exam, status, branches(code), batches(name), users(full_name, phone)")
        .is("deleted_at", null);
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
    } else if (reportType === "memberships") {
      const { data } = await supabase
        .from("memberships")
        .select("start_date, end_date, status, branches(code), students(users(full_name)), membership_plans(name, price)");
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
    } else if (reportType === "books_seats") {
      const { data } = await supabase
        .from("book_copies")
        .select("barcode, condition, availability_status, branches(code), books(title)")
        .is("deleted_at", null);
      setHeaders(["Branch", "Barcode", "Book Title", "Condition", "Availability"]);
      setRows(
        (data ?? []).map((c) => [
          c.branches?.code ?? "",
          c.barcode,
          c.books?.title ?? "",
          c.condition,
          c.availability_status,
        ])
      );
    } else if (reportType === "attendance") {
      const { data } = await supabase
        .from("student_attendance")
        .select("attendance_date, status, check_in_method, branches(code), students(users(full_name)), seats(seat_number)")
        .order("attendance_date", { ascending: false })
        .limit(100);
      setHeaders(["Date", "Branch", "Student", "Seat", "Method", "Status"]);
      setRows(
        (data ?? []).map((a) => [
          a.attendance_date,
          a.branches?.code ?? "",
          a.students?.users?.full_name ?? "",
          a.seats?.seat_number ?? "—",
          a.check_in_method,
          a.status,
        ])
      );
    } else {
      const [brRes, payRes, expRes] = await Promise.all([
        supabase.from("branches").select("id, code, name").is("deleted_at", null),
        supabase.from("payments").select("branch_id, amount").eq("status", "completed"),
        supabase.from("expenses").select("branch_id, amount"),
      ]);
      setHeaders(["Branch Code", "Branch Name", "Total Income (INR)", "Total Expenses (INR)", "Net Profit (INR)"]);
      setRows(
        (brRes.data ?? []).map((b) => {
          const inc = (payRes.data ?? []).filter((p) => p.branch_id === b.id).reduce((s, p) => s + Number(p.amount), 0);
          const exp = (expRes.data ?? []).filter((e) => e.branch_id === b.id).reduce((s, e) => s + Number(e.amount), 0);
          return [b.code, b.name, inc, exp, inc - exp];
        })
      );
    }
    setLoading(false);
  }, [reportType]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const activeTitle = REPORT_OPTIONS.find((r) => r.id === reportType)?.label ?? "Report";

  return (
    <div className="reports-management-page space-y-5">
      <PageHeader
        title="Reports & Analytics"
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
            <button onClick={() => exportToCSV(reportType, headers, rows)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button onClick={() => exportToExcel(reportType, activeTitle.slice(0, 28), headers, rows)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbded7] bg-white px-3 py-2.5 text-xs font-semibold text-[#0b3d33] shadow-sm transition hover:bg-[#f3f8f6]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0b6b57]" /> Excel
            </button>
            <button onClick={() => exportToPDF(activeTitle, reportType, headers, rows)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b3d33] px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        }
      />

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

      {/* Clean Data Table */}
      {loading ? (
        <LoadingState />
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
