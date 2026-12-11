"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Lock, Mail, Loader2, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("owner@sahyadrilibrary.in");
  const [password, setPassword] = useState("Owner@123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { data, error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    if (authErr || !data.user) {
      setLoading(false);
      setError(authErr?.message ?? "Authentication failed");
      return;
    }

    const { data: userRow, error: roleError } = await supabase
      .from("users")
      .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
      .eq("auth_user_id", data.user.id)
      .maybeSingle();

    if (roleError) {
      setLoading(false);
      setError(roleError.message);
      return;
    }
    const roles = (userRow?.user_roles ?? []).map((ur) => ur.roles?.code).filter(Boolean);
    const metaRole = data.user.app_metadata?.role;
    setLoading(false);

    if (roles.includes("owner") || metaRole === "owner") {
      router.replace("/admin");
    } else if (roles.includes("staff") || metaRole === "staff") {
      router.replace("/staff");
    } else if (roles.includes("student") || metaRole === "student") {
      router.replace("/student");
    } else {
      setError("No role assigned to this account. Please contact the Owner.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#014A5C] via-[#01526D] to-slate-900 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-white p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">
            SL
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Sahyadri Library Portal</h1>
            <p className="text-xs text-slate-500">Multi-Branch Library & MPSC Study Hall</p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => { setEmail("owner@sahyadrilibrary.in"); setPassword("Owner@123456"); }}
            className="rounded-lg border border-blue-200 bg-blue-50 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            Owner
          </button>
          <button
            type="button"
            onClick={() => { setEmail("sneha.pune@sahyadrilibrary.in"); setPassword("Staff@123456"); }}
            className="rounded-lg border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            Librarian
          </button>
          <button
            type="button"
            onClick={() => { setEmail("aarav.joshi@student.in"); setPassword("Student@123456"); }}
            className="rounded-lg border border-indigo-200 bg-indigo-50 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Student
          </button>
        </div>

        <div className="mb-5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
          <span>Role-Based Access & Data Isolation via Supabase RLS</span>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none" />
            </div>
          </div>

          <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In
          </button>
        </form>
      </div>
    </div>
  );
}
