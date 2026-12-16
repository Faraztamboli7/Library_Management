"use client";

import React, { useState } from "react";
import { Save, KeyRound, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge } from "@/components/ui";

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
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="View your academic registration details and update permitted contact information"
      />

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{err}</div>}

      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Read-only Approval-Controlled Info */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-[#005F5B]" /> Official Registration Details
            </h2>
            <StatusBadge status={ctx?.status ?? "pending"} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><span className="text-slate-500">Full Name</span><strong className="block text-sm">{ctx?.fullName}</strong></div>
            <div><span className="text-slate-500">Student ID</span><strong className="block text-sm">{ctx?.enrollmentNo}</strong></div>
            <div><span className="text-slate-500">Email</span><strong className="block text-sm">{ctx?.email}</strong></div>
            <div><span className="text-slate-500">Assigned Branch</span><strong className="block text-sm">{ctx?.branch?.name}</strong></div>
            <div><span className="text-slate-500">Assigned Batch</span><strong className="block text-sm">{ctx?.batch?.name ?? "—"}</strong></div>
            <div><span className="text-slate-500">Exam Category</span><strong className="block text-sm">{ctx?.targetExam}</strong></div>
            <div><span className="text-slate-500">Registered On</span><strong className="block text-sm">{ctx?.student?.created_at?.slice(0, 10)}</strong></div>
          </div>
          <p className="text-[11px] text-slate-400">Branch, batch, exam category, and approval status are controlled by Admin/Staff.</p>
        </div>

        {/* Permitted Editable Fields */}
        <div className="space-y-6">
          <form onSubmit={saveProfile} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-sm">
            <h2 className="text-sm font-bold text-slate-900">Update Contact Information</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone Number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Address</label>
              <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Profile Photo URL</label>
              <input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              <Save className="h-3.5 w-3.5" /> Save Changes
            </button>
          </form>

          <form onSubmit={changePassword} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-[#005F5B]" /> Change Password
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
            <button type="submit" className="rounded-lg bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              Update Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
