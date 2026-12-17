"use client";
import React, { useCallback, useEffect, useState } from "react";
import { LogIn, LogOut, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, LoadingState, PillSelect } from "@/components/ui";
export default function StaffAttendancePage() {
    const { branchId, ctx } = useStaffContext();
    const [attendance, setAttendance] = useState([]);
    const [students, setStudents] = useState([]);
    const [seats, setSeats] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [selectedStudentId, setSelectedStudentId] = useState("");
    const [selectedSeatId, setSelectedSeatId] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const [attRes, stuRes, seatRes] = await Promise.all([
            supabase
                .from("student_attendance")
                .select("*, students(enrollment_no, users(full_name)), seats(seat_number)")
                .eq("branch_id", branchId)
                .order("check_in_at", { ascending: false })
                .limit(50),
            supabase
                .from("students")
                .select("id, enrollment_no, users(full_name), memberships(status, end_date), seat_allocations(seat_id, status)")
                .eq("branch_id", branchId)
                .eq("status", "approved")
                .is("deleted_at", null),
            supabase.from("seats").select("id, seat_number, current_status").eq("branch_id", branchId).is("deleted_at", null),
        ]);
        setAttendance(attRes.data ?? []);
        setStudents(stuRes.data ?? []);
        setSeats(seatRes.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const handleCheckIn = async (e) => {
        e.preventDefault();
        setErrorMsg("");
        const stu = students.find((s) => s.id === selectedStudentId);
        if (!stu)
            return;
        const hasActiveMem = (stu.memberships ?? []).some((m) => m.status === "active" && m.end_date >= new Date().toISOString().slice(0, 10));
        if (!hasActiveMem) {
            setErrorMsg("Check-in blocked: Student does not have an active membership.");
            return;
        }
        const alreadyIn = attendance.some((a) => a.student_id === stu.id && a.status === "checked_in");
        if (alreadyIn) {
            setErrorMsg("Duplicate check-in prevented: Student is already checked in.");
            return;
        }
        const supabase = createClient();
        const { data } = await supabase
            .from("student_attendance")
            .insert({
            branch_id: branchId,
            student_id: stu.id,
            seat_id: selectedSeatId || null,
            check_in_method: "manual",
            status: "checked_in",
            recorded_by: ctx?.userId,
        })
            .select()
            .single();
        if (data) {
            await logAudit({ branchId, action: "CHECK_IN", tableName: "student_attendance", recordId: data.id });
        }
        setSelectedStudentId("");
        setSelectedSeatId("");
        loadData();
    };
    const handleCheckOut = async (a) => {
        const supabase = createClient();
        await supabase
            .from("student_attendance")
            .update({ check_out_at: new Date().toISOString(), status: "checked_out" })
            .eq("id", a.id);
        await logAudit({ branchId, action: "CHECK_OUT", tableName: "student_attendance", recordId: a.id });
        loadData();
    };
    const calcHours = (inTime, outTime) => {
        if (!outTime)
            return "Active";
        const diff = (new Date(outTime).getTime() - new Date(inTime).getTime()) / 3600000;
        return `${diff.toFixed(1)} hrs`;
    };
    const filtered = attendance.filter((a) => {
        const q = search.toLowerCase();
        return (a.students?.users?.full_name ?? "").toLowerCase().includes(q) || (a.students?.enrollment_no ?? "").toLowerCase().includes(q);
    });
    return (<div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        description="Student ID-based check-in/check-out with automatic seat status sync and study hour calculation"
        actions={
          <button type="submit" form="quick-student-check-in" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
            <LogIn className="h-4 w-4"/> Check In
          </button>
        }
      />

      <form id="quick-student-check-in" onSubmit={handleCheckIn} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700">
          <LogIn className="h-4 w-4"/> Quick Student Check-In
        </div>
        {errorMsg && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{errorMsg}</div>}
        <div className="w-full space-y-3">
          <div className="min-w-0">
            <label className="mb-1.5 block text-xs font-medium text-slate-600">Student</label>
            <PillSelect required value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
              <option value="">Select Student (ID / Name)...</option>
              {students.map((s) => (<option key={s.id} value={s.id}>{s.enrollment_no} — {s.users?.full_name}</option>))}
            </PillSelect>
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-medium text-slate-600">Optional seat</p>
            <div aria-label="Optional seat" className="flex flex-wrap justify-start gap-2">
              <button
                type="button"
                aria-pressed={!selectedSeatId}
                onClick={() => setSelectedSeatId("")}
                className={`inline-flex min-h-8 items-center justify-center rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  !selectedSeatId
                    ? "border-[#01526D] bg-[#E0F2FE] font-semibold text-[#01526D]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                No seat
              </button>
              {seats.filter((seat) => seat.current_status !== "maintenance").map((seat) => (
                <button
                  key={seat.id}
                  type="button"
                  aria-pressed={selectedSeatId === seat.id}
                  onClick={() => setSelectedSeatId(seat.id)}
                  className={`inline-flex min-h-8 items-center justify-center rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    selectedSeatId === seat.id
                      ? "border-[#01526D] bg-[#E0F2FE] font-semibold text-[#01526D]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {seat.seat_number} ({seat.current_status})
                </button>
              ))}
            </div>
          </div>
        </div>
      </form>

      <div className="flex w-full max-w-2xl items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <Search className="h-4 w-4 text-slate-400"/>
        <input placeholder="Filter attendance by student name or ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full text-sm focus:outline-none"/>
      </div>

      {loading ? <LoadingState /> : (<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Seat</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Study Hours</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((a) => (<tr key={a.id}>
                  <td className="px-4 py-3">{a.attendance_date}</td>
                  <td className="px-4 py-3 font-semibold">{a.students?.users?.full_name} ({a.students?.enrollment_no})</td>
                  <td className="px-4 py-3">{a.seats?.seat_number ?? "—"}</td>
                  <td className="px-4 py-3">{new Date(a.check_in_at).toLocaleTimeString()}</td>
                  <td className="px-4 py-3">{a.check_out_at ? new Date(a.check_out_at).toLocaleTimeString() : "—"}</td>
                  <td className="px-4 py-3 font-medium">{calcHours(a.check_in_at, a.check_out_at)}</td>
                  <td className="px-4 py-3"><StatusBadge status={a.status}/></td>
                  <td className="px-4 py-3 text-right">
                    {a.status === "checked_in" && (<button onClick={() => handleCheckOut(a)} className="inline-flex items-center gap-1 rounded bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100">
                        <LogOut className="h-3 w-3"/> Check Out
                      </button>)}
                  </td>
                </tr>))}
            </tbody>
          </table>
        </div>)}
    </div>);
}
