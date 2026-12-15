"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { exportToExcel, exportToPDF } from "@/lib/export";
import { PageHeader, LoadingState, PillSelect } from "@/components/ui";

const REPORT_OPTIONS = [
  { id: "students", label: "Branch Students" },
  { id: "books", label: "Book Stock" },
  { id: "attendance", label: "Daily Attendance" },
  { id: "seats", label: "Seat Status" },
  { id: "payments", label: "Collections" },
];

export default function StaffReportsPage() {
  const { branchId } = useStaffContext();
  const [report, setReport] = useState("students");
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [seatPie, setSeatPie] = useState([]);
  const [bookBar, setBookBar] = useState([]);
  const [payLine, setPayLine] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadCharts = useCallback(async () => {
    if (!branchId) return;
    const supabase = createClient();
    const [stRes, cpRes, payRes] = await Promise.all([
      supabase.from("seats").select("current_status").eq("branch_id", branchId).is("deleted_at", null),
      supabase.from("book_copies").select("availability_status").eq("branch_id", branchId).is("deleted_at", null),
      supabase.from("payments").select("paid_at, amount, status").eq("branch_id", branchId).eq("status", "completed"),
    ]);

    const seats = stRes.data ?? [];
    const copies = cpRes.data ?? [];
    const pays = payRes.data ?? [];

    setSeatPie(
      [
        { name: "Available", value: seats.filter((s) => s.current_status === "available").length },
        { name: "Occupied", value: seats.filter((s) => s.current_status === "occupied").length },
        { name: "Reserved", value: seats.filter((s) => s.current_status === "reserved").length },
      ].filter((d) => d.value > 0)
    );

    setBookBar([
      { status: "Available", count: copies.filter((c) => c.availability_status === "available").length },
      { status: "Issued", count: copies.filter((c) => c.availability_status === "issued").length },
      { status: "Reserved", count: copies.filter((c) => c.availability_status === "reserved").length },
    ]);

    const byDate = {};
    pays.forEach((p) => {
      const d = (p.paid_at || "").slice(5, 10);
      if (!d) return;
      byDate[d] = (byDate[d] || 0) + Number(p.amount || 0);
    });
    setPayLine(Object.entries(byDate).map(([date, amount]) => ({ date, amount })).slice(-8));
  }, [branchId]);

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    const supabase = createClient();
    if (report === "students") {
      const { data } = await supabase.from("students").select("enrollment_no, target_exam, status, users(full_name, phone)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Enrollment ID", "Name", "Phone", "Exam", "Status"]);
      setRows((data ?? []).map((s) => [s.enrollment_no, s.users?.full_name ?? "", s.users?.phone ?? "", s.target_exam, s.status]));
    } else if (report === "books") {
      const { data } = await supabase.from("book_copies").select("barcode, condition, availability_status, books(title)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Barcode", "Title", "Condition", "Availability"]);
      setRows((data ?? []).map((c) => [c.barcode, c.books?.title ?? "", c.condition, c.availability_status]));
    } else if (report === "attendance") {
      const { data } = await supabase.from("student_attendance").select("attendance_date, status, check_in_method, students(users(full_name)), seats(seat_number)").eq("branch_id", branchId).order("attendance_date", { ascending: false }).limit(100);
      setHeaders(["Date", "Student", "Seat", "Method", "Status"]);
      setRows((data ?? []).map((a) => [a.attendance_date, a.students?.users?.full_name ?? "", a.seats?.seat_number ?? "—", a.check_in_method, a.status]));
    } else if (report === "seats") {
      const { data } = await supabase.from("seats").select("seat_number, seat_type, current_status, study_halls(name)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Study Hall", "Seat #", "Type", "Status"]);
      setRows((data ?? []).map((s) => [s.study_halls?.name ?? "", s.seat_number, s.seat_type, s.current_status]));
    } else {
      const { data } = await supabase.from("payments").select("paid_at, payment_for, amount, payment_mode, status, payment_methods(name)").eq("branch_id", branchId).order("paid_at", { ascending: false });
      setHeaders(["Date", "Purpose", "Method", "Mode", "Amount (INR)", "Status"]);
      setRows((data ?? []).map((p) => [p.paid_at?.slice(0, 10) ?? "", p.payment_for, p.payment_methods?.name ?? "", p.payment_mode, Number(p.amount), p.status]));
    }
    setLoading(false);
  }, [branchId, report]);

  useEffect(() => {
    loadCharts();
  }, [loadCharts]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Reports & Analysis"
        description="Simple branch visual analytics and quick exports"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PillSelect
              value={report}
              onChange={(e) => setReport(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              {REPORT_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </PillSelect>
            <button onClick={() => exportToExcel(`branch_${report}`, report, headers, rows)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
            </button>
            <button onClick={() => exportToPDF(`Branch ${report.toUpperCase()} Report`, `branch_${report}`, headers, rows)} className="inline-flex items-center gap-1 rounded-lg bg-[#01526D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#013F55]">
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        }
      />

      {/* 3 Clean Branch Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Seat Occupancy</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={seatPie} dataKey="value" nameKey="name" cx="50%" cy="46%" innerRadius={42} outerRadius={68} paddingAngle={3}>
                  <Cell fill="#01526D" stroke="#fff" strokeWidth={2} />
                  <Cell fill="#334155" stroke="#fff" strokeWidth={2} />
                  <Cell fill="#D6A84F" stroke="#fff" strokeWidth={2} />
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Book Stock Status</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bookBar} barSize={28}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }} />
                <Bar dataKey="count" name="Copies" fill="#01526D" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Collections Trend (₹)</h2>
          <div className="h-52">
            {payLine.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No payments yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={payLine}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0" }} />
                  <Line type="monotone" dataKey="amount" name="Collected (₹)" stroke="#01526D" strokeWidth={2.5} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {loading ? <LoadingState /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>{headers.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">{r.map((c, j) => <td key={j} className="px-4 py-3">{String(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
