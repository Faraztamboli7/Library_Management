"use client";

import React, { useState } from "react";
import { Save, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader } from "@/components/ui";
import { Building2, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";

export default function StudentProfilePage() {
  const { ctx, refreshCtx } = useStudentContext();
  const [phone, setPhone] = useState(ctx?.phone ?? "");
  const [address, setAddress] = useState(ctx?.student?.address ?? "");
  const [avatarUrl, setAvatarUrl] = useState(ctx?.avatarUrl ?? "");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (!phone.trim()) {
      setErr("Phone number is required.");
      return;
    }
    const supabase = createClient();
    const [{ error: uErr }, { error: sErr }] = await Promise.all([
      supabase.from("users").update({ phone: phone.trim(), avatar_url: avatarUrl.trim() }).eq("id", ctx.userId),
      supabase.from("students").update({ address: address.trim() }).eq("id", ctx.studentId),
    ]);
    if (uErr || sErr) {
      setErr((uErr || sErr).message);
      return;
    }
    setMsg("Profile updated successfully.");
    refreshCtx();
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
    setMsg("Password updated securely.");
  };

  return (
    <div className="space-y-5">
      <PageHeader title="My Profile" description="Manage your student account and permitted contact information" />

      {msg && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{msg}</div>}
      {err && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</div>}

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0b3d33] via-[#0f5948] to-[#23735c] p-6 text-white shadow-[0_14px_35px_rgba(11,61,51,0.16)] sm:p-8">
        <div className="absolute -right-12 -top-20 h-56 w-56 rounded-full border-[28px] border-white/5" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-2xl font-bold uppercase shadow-inner">
            {(ctx?.fullName ?? "").trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("") || <UserRound className="h-7 w-7" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-100">Student account</p>
            <h2 className="mt-1 truncate text-2xl font-bold">{ctx?.fullName || "Student profile"}</h2>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-emerald-50/90">
              <span className="inline-flex items-center gap-2"><Mail className="h-4 w-4" />{ctx?.email || "Email not available"}</span>
              {phone && <span className="inline-flex items-center gap-2"><Phone className="h-4 w-4" />{phone}</span>}
            </div>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-emerald-50">
            <ShieldCheck className="h-4 w-4" /> {ctx?.status ?? "Pending"}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6">
          <div className="mb-5 flex items-center gap-3 border-b border-[#e8efec] pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9f4ef] text-[#0b6b57]"><UserRound className="h-5 w-5" /></span>
            <div><h2 className="text-base font-bold text-[#102a43]">Account information</h2><p className="mt-0.5 text-xs text-slate-500">Registration details and permitted contact updates.</p></div>
          </div>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div><dt className="text-xs font-semibold text-slate-500">Full name</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.fullName}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Student ID</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.enrollmentNo}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Email</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.email}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Assigned branch</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.branch?.name}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Assigned batch</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.batch?.name ?? "—"}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Exam category</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.targetExam}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Registered on</dt><dd className="mt-1 font-semibold text-slate-800">{ctx?.student?.created_at?.slice(0, 10) ?? "—"}</dd></div>
          </dl>
        </section>

        <div className="space-y-5">
          <form onSubmit={saveProfile} className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6 space-y-4 text-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9f4ef] text-[#0b6b57]"><Building2 className="h-5 w-5" /></span>
              <div><h2 className="text-base font-bold text-[#102a43]">Contact information</h2><p className="mt-0.5 text-xs text-slate-500">Update your permitted contact details.</p></div>
            </div>
            <div><label className="mb-1.5 block text-xs font-semibold text-slate-700">Phone number</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" /></div>
            <div><label className="mb-1.5 block text-xs font-semibold text-slate-700">Address</label><textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" /></div>
            <div><label className="mb-1.5 block text-xs font-semibold text-slate-700">Profile photo URL</label><input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" /></div>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]"><Save className="h-4 w-4" /> Save profile</button>
          </form>

          <form onSubmit={changePassword} className="rounded-2xl border border-[#dce8e4] bg-white p-5 shadow-[0_4px_18px_rgba(27,65,58,0.045)] sm:p-6">
            <div className="mb-4 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><KeyRound className="h-5 w-5" /></span><div><h2 className="text-base font-bold text-[#102a43]">Password & security</h2><p className="mt-0.5 text-xs text-slate-500">Choose a new password for your account.</p></div></div>
            <input type="password" required minLength={6} placeholder="New password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-[#fbfdfc] px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b57] focus:ring-2 focus:ring-[#0b6b57]/10" />
            <button type="submit" className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#dce8e4] bg-white px-4 py-2.5 text-xs font-semibold text-[#0b3d33] transition hover:bg-[#f3f8f6]"><KeyRound className="h-3.5 w-3.5" /> Update password</button>
          </form>
        </div>
      </div>
    </div>
  );
}
