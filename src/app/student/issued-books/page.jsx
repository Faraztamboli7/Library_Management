"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

export default function StudentIssuedBooksPage() {
  const { ctx } = useStudentContext();
  const [circulations, setCirculations] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [fines, setFines] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    try {
      await supabase.rpc("sync_overdue_book_fines", { p_branch_id: null, p_student_id: ctx.studentId });
    } catch {
      // Ignore if migration 025 has not been applied yet
    }
    const [cRes, rRes, fRes] = await Promise.all([
      supabase.from("book_circulations").select("*, book_copies(barcode, books(title, isbn))").eq("student_id", ctx.studentId).order("issued_at", { ascending: false }),
      supabase.from("book_reservations").select("*, books(title)").eq("student_id", ctx.studentId).order("reserved_at", { ascending: false }),
      supabase.from("book_fines").select("*").eq("student_id", ctx.studentId).order("created_at", { ascending: false }),
    ]);
    setCirculations(cRes.data ?? []);
    setReservations(rRes.data ?? []);
    setFines(fRes.data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader title="My Issued Books & Reservations" description="Track due dates, returned history, reservations, and overdue fines" />
      {loading ? <LoadingState /> : (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Book & Barcode</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Returned</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {circulations.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No book transactions yet.</td></tr>
                ) : circulations.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.book_copies?.books?.title} <span className="font-mono text-slate-500">({c.book_copies?.barcode})</span></td>
                    <td className="px-4 py-3">{c.issued_at?.slice(0, 10)}</td>
                    <td className="px-4 py-3 font-medium">{c.due_date}</td>
                    <td className="px-4 py-3">{c.returned_at ? c.returned_at.slice(0, 10) : "—"}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Reservations & Issue Requests</h3>
              {reservations.length === 0 ? <p className="text-slate-400">No reservations.</p> : reservations.map((r) => (
                <div key={r.id} className="flex justify-between border-b border-slate-100 py-2">
                  <span className="font-medium">{r.books?.title}</span>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Book Fines</h3>
              {fines.length === 0 ? <p className="text-slate-400">No fines.</p> : fines.map((f) => (
                <div key={f.id} className="flex justify-between border-b border-slate-100 py-2">
                  <span className="capitalize">{f.fine_reason} — ₹{f.amount}</span>
                  <StatusBadge status={f.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
