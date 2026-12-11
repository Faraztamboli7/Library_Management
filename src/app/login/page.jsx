"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Mail, KeyRound, Eye, EyeOff, Loader2 } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    const supabase = createClient();
    const { data, error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    if (authErr || !data.user) {
      setLoading(false);
      setError(authErr?.message ?? "Authentication failed");
      return;
    }

    const { data: userRow } = await supabase
      .from("users")
      .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
      .eq("auth_user_id", data.user.id)
      .maybeSingle();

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

  const handleForgotPassword = async () => {
    setError("");
    setInfo("");
    if (!email) {
      setError("Enter your email above first to receive a password reset link.");
      return;
    }
    const supabase = createClient();
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email);
    if (resetErr) {
      setError(resetErr.message);
      return;
    }
    setInfo("Password reset instructions sent to your email.");
  };

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center bg-cover bg-center p-4"
      style={{
        backgroundImage:
          "linear-gradient(rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.55)), url('/images/library-bg.jpg')",
      }}
    >
      <div className="w-full max-w-[420px] rounded-2xl border border-slate-200/80 bg-white px-8 py-7 shadow-2xl">
        {/* Sahyadri Library Logo */}
        <div className="flex flex-col items-center">
          <img
            src="/images/sahyadri-logo.jpg"
            alt="Sahyadri Library Management System"
            className="h-36 w-auto object-contain"
          />
          <div className="mt-2 w-full border-t border-slate-100" />
        </div>

        {/* Heading */}
        <div className="mt-4 text-center">
          <h1 className="text-lg font-bold text-slate-900">Sign in to your account</h1>
          <p className="mt-1 text-xs text-slate-500">Enter your credentials to access the library dashboard</p>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        {info && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            {info}
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email or Library ID</label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                placeholder="Enter email or library ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01526D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#01526D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300 accent-[#01526D]"
              />
              <span>Remember me</span>
            </label>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="font-semibold text-[#01526D] hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#01526D] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#014A5C] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In
          </button>
        </form>
      </div>

      {/* Footer */}
      <div className="mt-5 text-center text-[11px] text-slate-300/90 space-y-0.5">
        <p>Need help? Contact Library IT Support</p>
        <p className="tracking-wider">© 2026 SAHYADRI LIBRARY</p>
      </div>
    </div>
  );
}
