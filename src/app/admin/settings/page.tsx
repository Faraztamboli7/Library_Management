"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save, Shield, History, Settings as SettingsIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

export default function SettingsPage() {
  const [tab, setTab] = useState<"branch_rules" | "roles" | "system" | "audit">("branch_rules");
  const [branchSettings, setBranchSettings] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [sysSettings, setSysSettings] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [savedMsg, setSavedMsg] = useState("");

  const [newSysKey, setNewSysKey] = useState("");
  const [newSysVal, setNewSysVal] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [bsRes, rRes, sysRes, audRes] = await Promise.all([
      supabase.from("branch_settings").select("*, branches(code, name)"),
      supabase.from("roles").select("*, role_permissions(permissions(code, module))"),
      supabase.from("system_settings").select("*").order("setting_key"),
      supabase.from("audit_logs").select("*, branches(code), users(full_name)").order("created_at", { ascending: false }).limit(50),
    ]);
    setBranchSettings(bsRes.data ?? []);
    setRoles(rRes.data ?? []);
    setSysSettings(sysRes.data ?? []);
    setAuditLogs(audRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateBranchRule = async (bs: any) => {
    const supabase = createClient();
    await supabase
      .from("branch_settings")
      .update({
        max_books_per_student: Number(bs.max_books_per_student),
        loan_duration_days: Number(bs.loan_duration_days),
        daily_fine_amount: Number(bs.daily_fine_amount),
        seat_booking_advance_days: Number(bs.seat_booking_advance_days),
        auto_release_seat_minutes: Number(bs.auto_release_seat_minutes),
      })
      .eq("id", bs.id);
    await logAudit({ branchId: bs.branch_id, action: "UPDATE", tableName: "branch_settings", recordId: bs.id });
    setSavedMsg(`Updated rules for ${bs.branches?.code}`);
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const saveSystemSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("system_settings").upsert({ setting_key: newSysKey, setting_value: newSysVal }, { onConflict: "setting_key" });
    setNewSysKey("");
    setNewSysVal("");
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Audit Logs"
        description="Configure branch rules, RBAC permissions, payment & system settings, and inspect audit logs"
      />

      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">
          {savedMsg}
        </div>
      )}

      <div className="flex flex-wrap rounded-lg border border-slate-200 bg-white p-1 w-fit">
        <button onClick={() => setTab("branch_rules")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "branch_rules" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          Book & Seat Rules
        </button>
        <button onClick={() => setTab("roles")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "roles" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          Roles & Permissions
        </button>
        <button onClick={() => setTab("system")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "system" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          System & Gateway
        </button>
        <button onClick={() => setTab("audit")} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === "audit" ? "bg-blue-600 text-white" : "text-slate-600"}`}>
          Audit Logs
        </button>
      </div>

      {loading ? (
        <LoadingState />
      ) : tab === "branch_rules" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {branchSettings.map((bs, idx) => (
            <div key={bs.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
              <h3 className="text-sm font-bold text-slate-900">{bs.branches?.code} — {bs.branches?.name}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-500">Max Books / Student</label>
                  <input
                    type="number"
                    value={bs.max_books_per_student}
                    onChange={(e) => {
                      const copy = [...branchSettings];
                      copy[idx].max_books_per_student = e.target.value;
                      setBranchSettings(copy);
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-500">Loan Duration (Days)</label>
                  <input
                    type="number"
                    value={bs.loan_duration_days}
                    onChange={(e) => {
                      const copy = [...branchSettings];
                      copy[idx].loan_duration_days = e.target.value;
                      setBranchSettings(copy);
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-500">Daily Fine (₹)</label>
                  <input
                    type="number"
                    value={bs.daily_fine_amount}
                    onChange={(e) => {
                      const copy = [...branchSettings];
                      copy[idx].daily_fine_amount = e.target.value;
                      setBranchSettings(copy);
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-500">Seat Advance Days</label>
                  <input
                    type="number"
                    value={bs.seat_booking_advance_days}
                    onChange={(e) => {
                      const copy = [...branchSettings];
                      copy[idx].seat_booking_advance_days = e.target.value;
                      setBranchSettings(copy);
                    }}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
              </div>
              <button onClick={() => updateBranchRule(bs)} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700">
                <Save className="h-3.5 w-3.5" /> Save Branch Rules
              </button>
            </div>
          ))}
        </div>
      ) : tab === "roles" ? (
        <div className="space-y-4">
          {roles.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">{r.name} ({r.code})</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">{r.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(r.role_permissions ?? []).map((rp: any, i: number) => (
                  <span key={i} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    {rp.permissions?.code}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : tab === "system" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <form onSubmit={saveSystemSetting} className="flex flex-wrap gap-2">
            <input required placeholder="Setting Key (e.g. razorpay_mode)" value={newSysKey} onChange={(e) => setNewSysKey(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required placeholder="Setting Value (e.g. live)" value={newSysVal} onChange={(e) => setNewSysVal(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
              <SettingsIcon className="h-3.5 w-3.5" /> Save Setting
            </button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {sysSettings.map((s) => (
              <div key={s.id} className="flex justify-between py-2.5">
                <span className="font-mono font-semibold text-slate-800">{s.setting_key}</span>
                <span className="text-slate-600">{s.setting_value}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 text-slate-500"><History className="mr-1 inline h-3 w-3" />{new Date(a.created_at).toLocaleString()}</td>
                  <td className="px-4 py-3"><StatusBadge status={a.action} /></td>
                  <td className="px-4 py-3 font-mono">{a.table_name}</td>
                  <td className="px-4 py-3">{a.branches?.code ?? "Global"}</td>
                  <td className="px-4 py-3">{a.users?.full_name ?? "Owner"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
