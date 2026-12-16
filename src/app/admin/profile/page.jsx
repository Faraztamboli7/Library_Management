"use client";

import React, { useEffect, useState } from "react";
import { Save, KeyRound, Building2, ShieldCheck, UserRound, Mail, Phone } from "lucide-react";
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
    <div className="space-y-5">
      <PageHeader title="My Profile" description="Manage your owner account and library branches" />

      {msg && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{msg}</div>}
      {err && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</div>}

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0b3d33] via-[#0f5948] to-[#23735c] p-6 text-white shadow-[0_14px_35px_rgba(11,61,51,0.16)] sm:p-8">
        <div className="absolute -right-12 -top-20 h-56 w-56 rounded-full border-[28px] border-white/5" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl font-bold uppercase shadow-inner">
            {fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("") || <UserRound className="h-7 w-7" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-100">Owner account</p>
            <h2 className="mt-1 truncate text-2xl font-bold">{fullName || "Your profile"}</h2>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-emerald-50/90">
              <span className="inline-flex items-center gap-2"><Mail className="h-4 w-4" />{userRow?.email || "Email not available"}</span>
              {phone && <span className="inline-flex items-center gap-2"><Phone className="h-4 w-4" />{phone}</span>}
            </div>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-emerald-50">
            <ShieldCheck className="h-4 w-4" /> Account owner
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6">
          <div className="mb-5 flex items-center gap-3 border-b border-[#e8efec] pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9f4ef] text-[#0b6b57]"><UserRound className="h-5 w-5" /></span>
            <div><h2 className="text-base font-bold text-[#102a43]">Account information</h2><p className="mt-0.5 text-xs text-slate-500">Update the details associated with your account.</p></div>
          </div>
          <form onSubmit={saveProfile} className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Full name</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email address</label>
              <input disabled value={userRow?.email ?? ""} className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Phone number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" />
            </div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
              <Save className="h-4 w-4" /> Save profile
            </button>
          </form>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9f4ef] text-[#0b6b57]"><Building2 className="h-5 w-5" /></span>
                <div><h2 className="text-base font-bold text-[#102a43]">Managed branches</h2><p className="mt-0.5 text-xs text-slate-500">Branches in your library network</p></div>
              </div>
              <span className="rounded-full bg-[#e9f4ef] px-2.5 py-1 text-xs font-bold text-[#0b6b57]">{branches.length}</span>
            </div>
            {branches.length === 0 ? <p className="rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-500">No managed branches found.</p> : <div className="divide-y divide-[#edf2ef]">
              {branches.map((b) => <div key={b.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm font-semibold text-slate-800">{b.name}</span>
                <span className="text-xs text-slate-500">{b.code} · {b.city}</span>
              </div>)}
            </div>}
          </section>

          <form onSubmit={changePassword} className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><KeyRound className="h-5 w-5" /></span>
              <div><h2 className="text-base font-bold text-[#102a43]">Password & security</h2><p className="mt-0.5 text-xs text-slate-500">Choose a new password for your account.</p></div>
            </div>
            <input type="password" required minLength={6} placeholder="New password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" />
            <button type="submit" className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#dce8e4] bg-white px-4 py-2.5 text-xs font-semibold text-[#0b3d33] transition hover:bg-[#f3f8f6]">
              <KeyRound className="h-3.5 w-3.5" /> Update password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
