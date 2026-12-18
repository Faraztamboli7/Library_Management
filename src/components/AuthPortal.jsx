"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, GraduationCap, KeyRound, Loader2, Mail, ShieldCheck, Users } from "lucide-react";

const ROLES = [
  { code: "student", label: "Student", icon: GraduationCap },
  { code: "staff", label: "Staff", icon: Users },
  { code: "owner", label: "Owner", icon: ShieldCheck },
];

const ROLE_HOME = {
  student: "/student",
  staff: "/staff",
  owner: "/admin",
};

const ROLE_LABEL = Object.fromEntries(ROLES.map(({ code, label }) => [code, label]));

export default function AuthPortal() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const access = params.get("access");
    const passwordLink = params.get("passwordLink");
    if (access === "pending") {
      setInfo("Your student account is awaiting branch Librarian approval. You can sign in once approved.");
    } else if (access === "rejected") {
      setError("This registration was declined. Please contact the library for assistance.");
    } else if (access === "inactive") {
      setError("This student account is inactive. Please contact the library for assistance.");
    } else if (passwordLink === "complete") {
      setInfo("Password saved. Sign in with your email and new password.");
    } else if (passwordLink === "invalid" || passwordLink === "expired") {
      setError("That password link is invalid or expired. Ask the library to send a new one.");
    }
  }, []);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");

    const supabase = createClient();
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError || !data.user) {
      setLoading(false);
      setError(authError?.message ?? "Authentication failed. Check your email and password.");
      return;
    }

    const { data: userRow, error: userError } = await supabase
      .from("users")
      .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
      .eq("auth_user_id", data.user.id)
      .maybeSingle();

    const roles = (userRow?.user_roles ?? [])
      .map((userRole) => userRole.roles?.code)
      .filter((role) => ROLE_HOME[role]);

    if (userError || !userRow || roles.length === 0 || !roles.includes(selectedRole)) {
      await supabase.auth.signOut();
      setLoading(false);
      setError(userError || !userRow
        ? "We couldn't verify this account's role. Please try again."
        : roles.length > 0
          ? `This account is registered for ${roles.map((role) => ROLE_LABEL[role]).join(" or ")} access. Choose a matching role to sign in.`
          : "No role is assigned to this account. Please contact the Owner.");
      return;
    }

    const assignedRole = selectedRole;

    if (assignedRole === "student") {
      const { data: student, error: studentError } = await supabase
        .from("students")
        .select("status")
        .eq("user_id", userRow?.id)
        .is("deleted_at", null)
        .maybeSingle();

      if (studentError || student?.status !== "approved") {
        await supabase.auth.signOut();
        setLoading(false);
        setError(studentError
          ? "We couldn't verify your registration status. Please try again."
          : student?.status === "rejected"
            ? "Your registration was declined. Please contact the library for assistance."
            : student?.status === "pending"
              ? "Your student account is pending branch Librarian approval. You can sign in once approved."
              : "This student account is inactive. Please contact the library for assistance.");
        return;
      }
    }

    setLoading(false);
    router.replace(ROLE_HOME[assignedRole]);
  };

  return (
    <main
      className="relative flex min-h-screen items-center justify-center bg-cover bg-center px-4 py-10"
      style={{
        backgroundImage:
          "linear-gradient(120deg, rgba(8, 39, 37, 0.78), rgba(15, 23, 42, 0.46)), url('/images/library-bg.jpg')",
      }}
    >
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E5EEEE] bg-white shadow-2xl md:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden flex-col justify-between bg-gradient-to-b from-[#003F3D] via-[#004A47] to-[#005C58] p-10 text-white md:flex">
          <div>
            <img src="/images/sahyadri-logo.jpg" alt="Sahyadri Library" className="mb-10 h-24 w-auto rounded-xl bg-white p-2 object-contain shadow-sm" />
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#A8DCD5]">Sahyadri Library</p>
            <h1 className="mt-4 max-w-sm text-4xl font-semibold leading-tight">A better space to learn, read, and grow.</h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-teal-50/85">
              Access your library services and study resources from one secure place.
            </p>
          </div>
          <p className="text-xs text-[#A8DCD5]/85">© 2026 Sahyadri Library Management</p>
        </section>

        <section className="px-6 py-8 sm:px-10 sm:py-10">
          <div className="mb-7 text-center md:text-left">
            <img src="/images/sahyadri-logo.jpg" alt="Sahyadri Library" className="mx-auto mb-4 h-20 w-auto object-contain md:hidden" />
            <p className="text-sm font-semibold text-[#005F5B]">WELCOME BACK</p>
            <h2 className="mt-1 text-2xl font-semibold text-[#101828]">Sign in to your account</h2>
            <p className="mt-1 text-sm text-slate-500">Choose your account type to continue.</p>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F0F8F8] p-1" role="tablist" aria-label="Account type">
            {ROLES.map(({ code, label, icon: Icon }) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={selectedRole === code}
                onClick={() => {
                  setSelectedRole(code);
                  setError("");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  selectedRole === code ? "bg-white text-[#005F5B] shadow-sm" : "text-slate-500 hover:text-[#101828]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>

          {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
          {info && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">{info}</p>}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Email address</span>
              <span className="relative block">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border border-[#E5EEEE] py-2.5 pl-10 pr-3 text-sm text-[#101828] outline-none transition focus:border-[#005F5B] focus:ring-2 focus:ring-[#005F5B]/15"
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
              <span className="relative block">
                <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-[#E5EEEE] py-2.5 pl-10 pr-11 text-sm text-[#101828] outline-none transition focus:border-[#005F5B] focus:ring-2 focus:ring-[#005F5B]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-3 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  setError("");
                  setInfo("");
                  if (!email) {
                    setError("Enter your email address first to receive a password reset link.");
                    return;
                  }
                  const { error: resetError } = await createClient().auth.resetPasswordForEmail(email, {
                    redirectTo: `${window.location.origin}/set-password`,
                  });
                  if (resetError) setError(resetError.message);
                  else setInfo("Password reset instructions have been sent to your email.");
                }}
                className="text-xs font-semibold text-[#005F5B] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#005F5B] py-3 text-sm font-semibold text-white transition hover:bg-[#004A47] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign in as {ROLE_LABEL[selectedRole]}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E5EEEE] pt-5 text-center">
            <p className="text-sm text-slate-600">New to Sahyadri Library?</p>
            <Link href="/register" className="mt-2 inline-flex items-center justify-center rounded-xl border border-[#005F5B]/25 px-4 py-2 text-sm font-semibold text-[#005F5B] transition hover:bg-[#E6F4F2]">
              New Student Registration
            </Link>
            <p className="mt-4 text-xs text-slate-400">Need help? Contact Library IT Support</p>
          </div>
        </section>
      </div>
    </main>
  );
}
