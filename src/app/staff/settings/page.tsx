"use client";

import React, { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { PageHeader, LoadingState } from "@/components/ui";

export default function StaffSettingsPage() {
  const { branchId } = useStaffContext();
  const [rules, setRules] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!branchId) return;
    const supabase = createClient();
    supabase
      .from("branch_settings")
      .select("*, branches(code, name)")
      .eq("branch_id", branchId)
      .maybeSingle()
      .then(({ data }) => {
        setRules(data);
        setLoading(false);
      });
  }, [branchId]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Rules & Settings"
        description="View Admin-configured book issue, fine, and seat booking rules for your assigned branch"
      />
      {loading ? <LoadingState /> : !rules ? (
        <p className="text-xs text-slate-500">No branch rules configured.</p>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 max-w-2xl">
          <div><span className="text-slate-500">Branch</span><strong className="block text-sm">{rules.branches?.name}</strong></div>
          <div><span className="text-slate-500">Max Books / Student</span><strong className="block text-sm">{rules.max_books_per_student}</strong></div>
          <div><span className="text-slate-500">Loan Duration</span><strong className="block text-sm">{rules.loan_duration_days} days</strong></div>
          <div><span className="text-slate-500">Daily Late Fine</span><strong className="block text-sm">₹{rules.daily_fine_amount}</strong></div>
          <div><span className="text-slate-500">Seat Advance Booking</span><strong className="block text-sm">{rules.seat_booking_advance_days} days</strong></div>
          <div><span className="text-slate-500">Auto-Release Seat</span><strong className="block text-sm">{rules.auto_release_seat_minutes} mins</strong></div>
        </div>
      )}
    </div>
  );
}
