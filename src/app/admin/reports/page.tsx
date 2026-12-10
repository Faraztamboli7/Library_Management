"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { exportToCSV, exportToExcel, exportToPDF } from "@/lib/export";
import { PageHeader, LoadingState } from "@/components/ui";

type ReportType =
  | "branch_students"
  | "batch_students"
  | "memberships"
  | "book_stock"
  | "attendance"
  | "seat_occupancy"
  | "locker_allocation"
  | "daily_collections"
  | "monthly_pl";

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: "branch_students", label: "Branch-wise Students" },
  { id: "batch_students", label: "Batch-wise Students" },
  { id: "memberships", label: "Memberships Report" },
  { id: "book_stock", label: "Book Stock & Transactions" },
  { id: "attendance", label: "Student Attendance" },
  { id: "seat_occupancy", label: "Seat Occupancy" },
  { id: "locker_allocation", label: "Locker Allocation" },
  { id: "daily_collections", label: "Daily Collections" },
  { id: "monthly_pl", label: "Monthly Income, Expenses & P&L" },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportType>("branch_students");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<(string | number)[][]>([]);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();

    if (reportType === "branch_students") {
      const { data } = await supabase.from("students").select("enrollment_no, target_exam, status, branches(code, name), users(full_name, phone)").is("deleted_at", null);
      setHeaders(["Branch", "Enrollment No", "Student Name", "Phone", "Target Exam", "Status"]);
      setRows((data ?? []).map((s: any) => [s.branches?.code ?? "", s.enrollment_no, s.users?.full_name ?? "", s.users?.phone ?? "", s.target_exam, s.status]));
    } else if (reportType === "batch_students") {
      const { data } = await supabase.from("students").select("enrollment_no, status, batches(name), branches(code), users(full_name)").is("deleted_at", null);
      setHeaders(["Batch", "Branch", "Enrollment No", "Student Name", "Status"]);
      setRows((data ?? []).map((s: any) => [s.batches?.name ?? "Unassigned", s.branches?.code ?? "", s.enrollment_no, s.users?.full_name ?? "", s.status]));
    } else if (reportType === "memberships") {
      const { data } = await supabase.from("memberships").select("start_date, end_date, status, branches(code), students(enrollment_no, users(full_name)), membership_plans(name, price)");
      setHeaders(["Branch", "Student", "Plan", "Fee (INR)", "Start", "End", "Status"]);
      setRows((data ?? []).map((m: any) => [m.branches?.code ?? "", m.students?.users?.full_name ?? "", m.membership_plans?.name ?? "", Number(m.membership_plans?.price ?? 0), m.start_date, m.end_date, m.status]));
    } else if (reportType === "book_stock") {
      const { data } = await supabase.from("book_copies").select("barcode, condition, availability_status, branches(code), books(title, isbn)").is("deleted_at", null);
      setHeaders(["Branch", "Barcode", "Title", "ISBN", "Condition", "Availability"]);
      setRows((data ?? []).map((c: any) => [c.branches?.code ?? "", c.barcode, c.books?.title ?? "", c.books?.isbn ?? "", c.condition, c.availability_status]));
    } else if (reportType === "attendance") {
      const { data } = await supabase.from("student_attendance").select("attendance_date, status, check_in_method, branches(code), students(enrollment_no, users(full_name)), seats(seat_number)").order("attendance_date", { ascending: false }).limit(100);
      setHeaders(["Date", "Branch", "Student", "Seat", "Method", "Status"]);
      setRows((data ?? []).map((a: any) => [a.attendance_date, a.branches?.code ?? "", a.students?.users?.full_name ?? "", a.seats?.seat_number ?? "—", a.check_in_method, a.status]));
    } else if (reportType === "seat_occupancy") {
      const { data } = await supabase.from("seats").select("seat_number, seat_type, current_status, branches(code), study_halls(name)").is("deleted_at", null);
      setHeaders(["Branch", "Study Hall", "Seat #", "Type", "Current Status"]);
      setRows((data ?? []).map((s: any) => [s.branches?.code ?? "", s.study_halls?.name ?? "", s.seat_number, s.seat_type, s.current_status]));
    } else if (reportType === "locker_allocation") {
      const { data } = await supabase.from("locker_allocations").select("start_date, end_date, status, branches(code), lockers(locker_number, monthly_fee), students(users(full_name))");
      setHeaders(["Branch", "Locker #", "Student", "Fee", "Start", "End", "Status"]);
      setRows((data ?? []).map((l: any) => [l.branches?.code ?? "", l.lockers?.locker_number ?? "", l.students?.users?.full_name ?? "", Number(l.lockers?.monthly_fee ?? 0), l.start_date, l.end_date, l.status]));
    } else if (reportType === "daily_collections") {
      const { data } = await supabase.from("payments").select("paid_at, payment_for, amount, payment_mode, status, branches(code), payment_methods(name)").order("paid_at", { ascending: false });
      setHeaders(["Date", "Branch", "Purpose", "Method", "Mode", "Amount (INR)", "Status"]);
      setRows((data ?? []).map((p: any) => [p.paid_at?.slice(0, 10) ?? "", p.branches?.code ?? "", p.payment_for, p.payment_methods?.name ?? "", p.payment_mode, Number(p.amount), p.status]));
    } else {
      const [brRes, payRes, expRes] = await Promise.all([
        supabase.from("branches").select("id, code, name").is("deleted_at", null),
        supabase.from("payments").select("branch_id, amount").eq("status", "completed"),
        supabase.from("expenses").select("branch_id, amount"),
      ]);
      setHeaders(["Branch Code", "Branch Name", "Total Income (INR)", "Total Expenses (INR)", "Net Profit (INR)"]);
      setRows(
        (brRes.data ?? []).map((b: any) => {
          const inc = (payRes.data ?? []).filter((p: any) => p.branch_id === b.id).reduce((s: number, p: any) => s + Number(p.amount), 0);
          const exp = (expRes.data ?? []).filter((e: any) => e.branch_id === b.id).reduce((s: number, e: any) => s + Number(e.amount), 0);
          return [b.code, b.name, inc, exp, inc - exp];
        })
      );
    }

    setLoading(false);
  }, [reportType]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const activeTitle = REPORT_OPTIONS.find((r) => r.id === reportType)?.label ?? "Report";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Generate live operational and financial reports with PDF, Excel, and CSV export"
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => exportToCSV(reportType, headers, rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button onClick={() => exportToExcel(reportType, activeTitle.slice(0, 28), headers, rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
            </button>
            <button onClick={() => exportToPDF(activeTitle, reportType, headers, rows)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <FileText className="h-3.5 w-3.5" /> Export PDF
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {REPORT_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            onClick={() => setReportType(opt.id)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              reportType === opt.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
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
