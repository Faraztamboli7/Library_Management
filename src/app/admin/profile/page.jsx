"use client";

import React, { useEffect, useState } from "react";
import { Save, KeyRound, Building2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHeader, LoadingState } from "@/components/ui";

export default function AdminProfilePage() {
  const [userRow, setUserRow] = useState(null);
  const [branches, setBranches] = useState([]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user?.id;
      if (!uid) return;
      const [uRes, bRes] = await Promise.all([
        supabase.from("users").select("*").eq("auth_user_id", uid).maybeSingle(),
        supabase.from("branches").select("id, code, name, city").is("deleted_at", null).order("code"),
      ]);
      if (uRes.data) {
        setUserRow(uRes.data);
        setFullName(uRes.data.full_name ?? "");
        setPhone(uRes.data.phone ?? "");
      }
      setBranches(bRes.data ?? []);
      setLoading(false);
    });
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!userRow) return;
    setMsg("");
    setErr("");
    const supabase = createClient();
    const { error } = await supabase.from("users").update({ full_name: fullName, phone }).eq("id", userRow.id);
    if (error) {
      setErr(error.message);
      return;
    }
    setMsg("Owner profile updated.");
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (password.length < 6) {
      setErr("Password must be at least 6 characters.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setErr(error.message);
      return;
    }
    setPassword("");
    setMsg("Password updated successfully.");
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="h-4 w-4 text-[#01526D]" />
            <h2 className="text-sm font-bold text-slate-900">Owner Account Information</h2>
          </div>
          <form onSubmit={saveProfile} className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <input disabled value={userRow?.email ?? ""} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#01526D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#014A5C]">
              <Save className="h-3.5 w-3.5" /> Save Profile
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-[#01526D]" /> Managed Branches ({branches.length})
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {branches.map((b) => (
                <div key={b.id} className="flex justify-between py-2">
                  <span className="font-semibold text-slate-800">{b.name}</span>
                  <span className="text-slate-500">{b.code} · {b.city}</span>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={changePassword} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-[#01526D]" /> Change Password
            </h2>
            <input
              type="password"
              required
              minLength={6}
              placeholder="New password (min 6 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              Update Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
