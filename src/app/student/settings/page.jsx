"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader } from "@/components/ui";

export default function StudentSettingsPage() {
  const { ctx } = useStudentContext();
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [testAlerts, setTestAlerts] = useState(true);

  return (
    <div className="space-y-6">
      <PageHeader title="Student Settings" description="Manage your portal preferences and account security" />
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 max-w-xl text-xs">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-bold text-slate-900">Membership & Book Due Reminders</p>
            <p className="text-slate-500">Receive alerts before expiry or book due dates</p>
          </div>
          <input type="checkbox" checked={emailAlerts} onChange={(e) => setEmailAlerts(e.target.checked)} />
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div>
            <p className="font-bold text-slate-900">New MPSC Mock Test Alerts</p>
            <p className="text-slate-500">Notify when new Prelims/Mains tests are published</p>
          </div>
          <input type="checkbox" checked={testAlerts} onChange={(e) => setTestAlerts(e.target.checked)} />
        </div>
        <div className="border-t border-slate-100 pt-3 flex justify-between items-center">
          <span className="text-slate-500">Signed in as <strong>{ctx?.email}</strong></span>
          <Link href="/student/profile" className="font-semibold text-indigo-600 hover:underline">Change Password →</Link>
        </div>
      </div>
    </div>
  );
}
