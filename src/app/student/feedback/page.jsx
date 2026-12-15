"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, LoadingState } from "@/components/ui";

export default function StudentFeedbackPage() {
  const { ctx } = useStudentContext();
  const [tickets, setTickets] = useState([]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.userId) return;
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("sender_id", ctx.userId)
      .order("created_at", { ascending: false });
    setTickets(data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const submitFeedback = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    const supabase = createClient();
    let submitError;
    try {
      ({ error: submitError } = await supabase.from("notifications").insert({
        branch_id: ctx.branchId,
        title: `[Feedback] ${subject}`,
        message,
        notification_type: "system",
        target_role_code: "staff",
        sender_id: ctx.userId,
        is_announcement: false,
      }));
    } catch {
      setError("Your request could not be sent. Check your connection and try again.");
      return;
    }
    if (submitError) {
      setError("Your request could not be sent. Please try again.");
      return;
    }
    setSubject("");
    setMessage("");
    setMsg("Your feedback/support request has been sent to your branch staff.");
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Feedback & Support" description="Submit library feedback, complaints, or support requests to branch staff" />
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{error}</div>}

      <form onSubmit={submitFeedback} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 max-w-2xl">
        <h2 className="text-sm font-bold text-slate-900">Raise a Support Request / Feedback</h2>
        <input required placeholder="Subject (e.g. Wi-Fi speed in Hall A)" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <textarea required rows={3} placeholder="Describe your feedback or issue..." value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
          <Send className="h-3.5 w-3.5" /> Submit Request
        </button>
      </form>

      {loading ? <LoadingState /> : (
        <div className="space-y-2 max-w-2xl">
          <h3 className="text-sm font-bold text-slate-900">My Submitted Requests</h3>
          {tickets.length === 0 ? <p className="text-xs text-slate-400">No requests submitted yet.</p> : tickets.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="font-bold text-slate-900">{t.title}</p>
              <p className="mt-1 text-slate-600">{t.message}</p>
              <p className="mt-1 text-[11px] text-slate-400">Submitted: {new Date(t.created_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
