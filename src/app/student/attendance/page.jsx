"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LogIn, LogOut, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";
import DashboardKpiCard from "@/components/DashboardKpiCard";

export default function StudentAttendancePage() {
  const { ctx } = useStudentContext();
  const [records, setRecords] = useState([]);
  const [activeSeatId, setActiveSeatId] = useState(null);
  const [hasActiveMem, setHasActiveMem] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const [attRes, seatRes, memRes] = await Promise.all([
      supabase.from("student_attendance").select("*, seats(seat_number)").eq("student_id", ctx.studentId).order("check_in_at", { ascending: false }).limit(40),
      supabase.from("seat_allocations").select("seat_id").eq("student_id", ctx.studentId).in("status", ["booked", "active"]).gte("end_date", today).limit(1).maybeSingle(),
      supabase.from("memberships").select("id").eq("student_id", ctx.studentId).eq("status", "active").gte("end_date", today).limit(1),
    ]);
    setRecords(attRes.data ?? []);
    setActiveSeatId(seatRes.data?.seat_id ?? null);
    setHasActiveMem((memRes.data ?? []).length > 0);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSession = records.find((r) => r.status === "checked_in");

  const handleCheckIn = async () => {
    setErr("");
    setMsg("");
    if (!hasActiveMem) {
      setErr("An active membership is required to check in.");
      return;
    }
    if (activeSession) {
      setErr("You are already checked in.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("student_attendance").insert({
      branch_id: ctx.branchId,
      student_id: ctx.studentId,
      seat_id: activeSeatId,
      check_in_method: "qr",
      status: "checked_in",
    });
    if (error) {
      setErr(error.message);
      return;
    }
    setMsg("Checked in! Your assigned seat has been marked Occupied.");
    loadData();
  };

  const handleCheckOut = async () => {
    if (!activeSession) return;
    setErr("");
    setMsg("");
    const supabase = createClient();
    let error;
    try {
      ({ error } = await supabase.from("student_attendance").update({ check_out_at: new Date().toISOString(), status: "checked_out" }).eq("id", activeSession.id));
    } catch {
      setErr("Could not check out. Check your connection and try again.");
      return;
    }
    if (error) {
      setErr(error.message);
      return;
    }
    setMsg("Checked out! Your seat has been released.");
    loadData();
  };

  const totalHours = records.reduce((s, r) => {
    if (!r.check_out_at) return s;
    return s + (new Date(r.check_out_at).getTime() - new Date(r.check_in_at).getTime()) / 3600000;
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance & Study Hours"
        description="Check in/out of the study hall and track your daily, weekly, and monthly study hours"
        actions={
          activeSession ? (
            <button onClick={handleCheckOut} className="inline-flex items-center gap-2 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              <LogOut className="h-4 w-4" /> Check Out Now
            </button>
          ) : (
            <button onClick={handleCheckIn} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
              <LogIn className="h-4 w-4" /> Check In Now
            </button>
          )
        }
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardKpiCard title="Current Status" value={activeSession ? "Checked In" : "Checked Out"} subtitle="Study hall session" icon={Clock} tone={activeSession ? "teal" : "mint"} valueClassName="truncate text-[20px] leading-tight" />
        <DashboardKpiCard title="Total Sessions" value={records.length} subtitle="Attendance records" icon={Clock} tone="teal" />
        <DashboardKpiCard title="Total Study Hours" value={`${totalHours.toFixed(1)} hrs`} subtitle="Recorded study time" icon={Clock} tone="blue" />
      </div>

      {loading ? <LoadingState /> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Seat</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">{r.attendance_date}</td>
                  <td className="px-4 py-3">{r.seats?.seat_number ?? "—"}</td>
                  <td className="px-4 py-3">{new Date(r.check_in_at).toLocaleTimeString()}</td>
                  <td className="px-4 py-3">{r.check_out_at ? new Date(r.check_out_at).toLocaleTimeString() : "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
