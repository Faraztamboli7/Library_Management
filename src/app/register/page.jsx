"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { StyledDropdown } from "@/components/ui";

export default function StudentRegistrationPage() {
  const router = useRouter();
  const [branches, setBranches] = useState([]);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "", branchId: "" });

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const response = await fetch("/api/public/branches", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error ?? "We couldn't load available branches.");
        }
        setBranches(result.branches ?? []);
      } catch (branchError) {
        console.error("Unable to load public registration branches:", branchError);
        setError(branchError.message ?? "We couldn't load available branches. Please refresh and try again.");
      } finally {
        setLoadingBranches(false);
      }
    };
    loadBranches();
  }, []);

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const { data, error: signupError } = await createClient().auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        options: {
          data: {
            registration_type: "student",
            full_name: form.fullName.trim(),
            phone: form.phone.trim(),
            branch_id: form.branchId,
          },
        },
      });
      if (signupError) {
        setError(signupError.message ?? "Registration could not be completed.");
      } else if (!data.user) {
        setError("Registration could not be completed. Please try again.");
      } else {
        await triggerNotificationEvent({
          eventType: "registration_submitted",
          title: `New student registration – ${form.fullName.trim()}`,
          message: `${form.fullName.trim()} (${form.email.trim().toLowerCase()}) submitted a registration request for branch Librarian approval.`,
          branchId: form.branchId || null,
          targetRoleCode: "staff",
        });
        setSubmitted(true);
      }
    } catch {
      setError("Unable to reach the registration service. Please try again.");
    }
    setSubmitting(false);
  };

  const inputClass = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#01526D] focus:ring-2 focus:ring-[#01526D]/15";

  return (
    <main
      className="flex min-h-screen items-center justify-center bg-cover bg-center px-4 py-10"
      style={{
        backgroundImage:
          "linear-gradient(120deg, rgba(8, 39, 37, 0.78), rgba(15, 23, 42, 0.46)), url('/images/library-bg.jpg')",
      }}
    >
      <section className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl sm:p-9">
        <Link href="/login" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-[#01526D]">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>

        {submitted ? (
          <div className="py-12 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-[#01526D]" />
            <h1 className="mt-5 text-2xl font-semibold text-slate-900">Request submitted</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600">
              Your student account is pending branch Librarian approval. If email verification is enabled, confirm your email as well. Access is available after approval.
            </p>
            <button
              type="button"
              onClick={() => router.replace("/login?access=pending")}
              className="mt-6 rounded-lg bg-[#01526D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#013F55]"
            >
              Return to sign in
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 flex items-center gap-4">
              <img src="/images/sahyadri-logo.jpg" alt="Sahyadri Library" className="h-16 w-16 rounded-xl border border-slate-100 object-contain p-1" />
              <div>
                <p className="text-sm font-semibold text-[#01526D]">STUDENT ONBOARDING</p>
                <h1 className="mt-1 text-2xl font-semibold text-slate-900">Create your account</h1>
                <p className="mt-1 text-sm text-slate-500">Choose a branch and submit your details for approval.</p>
              </div>
            </div>

            {error && <p role="alert" className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Full name</span>
                <input className={inputClass} name="fullName" autoComplete="name" required minLength={2} maxLength={150} value={form.fullName} onChange={updateField} placeholder="Your full name" />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Email address</span>
                  <input className={inputClass} name="email" type="email" autoComplete="email" required value={form.email} onChange={updateField} placeholder="you@example.com" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Phone number</span>
                  <input className={inputClass} name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={20} value={form.phone} onChange={updateField} placeholder="+91 98765 43210" />
                </label>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Choose your branch</span>
                <StyledDropdown
                  required
                  label="Choose your branch"
                  value={form.branchId}
                  onChange={(branchId) => setForm((current) => ({ ...current, branchId }))}
                  disabled={loadingBranches || branches.length === 0}
                  className="w-full"
                  triggerClassName="rounded-lg border-slate-300 text-slate-900 focus:border-[#01526D] focus:ring-2 focus:ring-[#01526D]/15"
                  options={[
                    {
                      value: "",
                      label: loadingBranches ? "Loading branches..." : branches.length ? "Select a branch" : "No active branches available",
                    },
                    ...branches.map((branch) => ({
                      value: branch.id,
                      label: `${branch.code} — ${branch.name}${branch.city ? `, ${branch.city}` : ""}`,
                    })),
                  ]}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
                <input className={inputClass} name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password} onChange={updateField} placeholder="At least 8 characters" />
              </label>

              <button
                type="submit"
                disabled={submitting || loadingBranches || branches.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#01526D] py-3 text-sm font-semibold text-white transition hover:bg-[#013F55] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit registration
              </button>
            </form>
            <p className="mt-4 text-center text-xs leading-5 text-slate-500">
              Your account remains unavailable until an Owner approves your registration.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
