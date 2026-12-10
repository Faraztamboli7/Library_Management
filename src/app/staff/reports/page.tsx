"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { exportToExcel, exportToPDF } from "@/lib/export";
import { PageHeader, LoadingState } from "@/components/ui";

type StaffReport = "students" | "books" | "attendance" | "seats" | "payments";

export default function StaffReportsPage() {
  const { branchId } = useStaffContext();
  const [report, setReport] = useState<StaffReport>("students");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<(string | number)[][]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    const supabase = createClient();
    if (report === "students") {
      const { data } = await supabase.from("students").select("enrollment_no, target_exam, status, users(full_name, phone)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Enrollment ID", "Name", "Phone", "Exam", "Status"]);
      setRows((data ?? []).map((s: any) => [s.enrollment_no, s.users?.full_name ?? "", s.users?.phone ?? "", s.target_exam, s.status]));
    } else if (report === "books") {
      const { data } = await supabase.from("book_copies").select("barcode, condition, availability_status, books(title)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Barcode", "Title", "Condition", "Availability"]);
      setRows((data ?? []).map((c: any) => [c.barcode, c.books?.title ?? "", c.condition, c.availability_status]));
    } else if (report === "attendance") {
      const { data } = await supabase.from("student_attendance").select("attendance_date, status, check_in_method, students(users(full_name)), seats(seat_number)").eq("branch_id", branchId).order("attendance_date", { ascending: false }).limit(100);
      setHeaders(["Date", "Student", "Seat", "Method", "Status"]);
      setRows((data ?? []).map((a: any) => [a.attendance_date, a.students?.users?.full_name ?? "", a.seats?.seat_number ?? "—", a.check_in_method, a.status]));
    } else if (report === "seats") {
      const { data } = await supabase.from("seats").select("seat_number, seat_type, current_status, study_halls(name)").eq("branch_id", branchId).is("deleted_at", null);
      setHeaders(["Study Hall", "Seat #", "Type", "Status"]);
      setRows((data ?? []).map((s: any) => [s.study_halls?.name ?? "", s.seat_number, s.seat_type, s.current_status]));
    } else {
      const { data } = await supabase.from("payments").select("paid_at, payment_for, amount, payment_mode, status, payment_methods(name)").eq("branch_id", branchId).order("paid_at", { ascending: false });
      setHeaders(["Date", "Purpose", "Method", "Mode", "Amount (INR)", "Status"]);
      setRows((data ?? []).map((p: any) => [p.paid_at?.slice(0, 10) ?? "", p.payment_for, p.payment_methods?.name ?? "", p.payment_mode, Number(p.amount), p.status]));
    }
    setLoading(false);
  }, [branchId, report]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Daily Reports"
        description="Generate and export branch-level operational reports"
        actions={
          <div className="flex gap-2">
            <button onClick={() => exportToExcel(`branch_${report}`, report, headers, rows)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
            </button>
            <button onClick={() => exportToPDF(`Branch ${report.toUpperCase()} Report`, `branch_${report}`, headers, rows)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(["students", "books", "attendance", "seats", "payments"] as StaffReport[]).map((r) => (
          <button key={r} onClick={() => setReport(r)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${report === r ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>
            {r} Report
          </button>
        ))}
      </div>

      {loading ? <LoadingState /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>{headers.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-3">{String(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
