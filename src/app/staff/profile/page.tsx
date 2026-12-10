"use client";

import React, { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

export default function StaffProfilePage() {
  const { ctx, branchId } = useStaffContext();
  const [salaries, setSalaries] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ctx?.staffId) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    Promise.all([
      supabase.from("salaries").select("*").eq("staff_id", ctx.staffId).order("salary_month", { ascending: false }),
      supabase.from("staff_attendance").select("*").eq("staff_id", ctx.staffId).order("attendance_date", { ascending: false }).limit(10),
    ]).then(([s, a]) => {
      setSalaries(s.data ?? []);
      setAttendance(a.data ?? []);
      setLoading(false);
    });
  }, [ctx?.staffId]);

  const markSelfCheckIn = async () => {
    if (!ctx?.staffId || !branchId) return;
    const supabase = createClient();
    await supabase.from("staff_attendance").upsert(
      { staff_id: ctx.staffId, branch_id: branchId, attendance_date: new Date().toISOString().slice(0, 10), check_in_at: new Date().toISOString(), status: "present" },
      { onConflict: "staff_id,branch_id,attendance_date" }
    );
    const { data } = await supabase.from("staff_attendance").select("*").eq("staff_id", ctx.staffId).order("attendance_date", { ascending: false }).limit(10);
    setAttendance(data ?? []);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Your staff details, assigned branches, salary slips, and attendance"
        actions={
          ctx?.staffId ? (
            <button onClick={markSelfCheckIn} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
              Mark Today&apos;s Attendance
            </button>
          ) : null
        }
      />

      {loading ? <LoadingState /> : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Account Details</h3>
            <p>Name: <strong>{ctx?.fullName}</strong></p>
            <p>Email: <strong>{ctx?.email}</strong></p>
            <p>Employee Code: <strong>{ctx?.employeeCode}</strong></p>
            <p>Designation: <strong>{ctx?.designation}</strong></p>
            <p>Assigned Branches: <strong>{ctx?.branches.map((b) => b.code).join(", ")}</strong></p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Recent Attendance</h3>
            {attendance.length === 0 ? <p className="text-slate-400">No attendance logs yet.</p> : attendance.map((a) => (
              <div key={a.id} className="flex justify-between border-b border-slate-100 py-1.5">
                <span>{a.attendance_date}</span>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs lg:col-span-2">
            <h3 className="text-sm font-bold text-slate-900">Salary History</h3>
            {salaries.length === 0 ? <p className="text-slate-400">No salary records yet.</p> : salaries.map((s) => (
              <div key={s.id} className="flex justify-between border-b border-slate-100 py-1.5">
                <span>{s.salary_month}</span>
                <strong>₹{s.net_amount}</strong>
                <StatusBadge status={s.payment_status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
