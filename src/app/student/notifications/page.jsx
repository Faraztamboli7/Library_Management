"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

export default function StudentNotificationsPage() {
  const { ctx } = useStudentContext();
  const [notifs, setNotifs] = useState([]);
  const [readIds, setReadIds] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!ctx?.branchId) return;
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .or(`branch_id.is.null,branch_id.eq.${ctx.branchId}`)
      .order("published_at", { ascending: false });
    setNotifs(data ?? []);
    setReadIds(JSON.parse(localStorage.getItem(`notif_read_${ctx.userId}`) || "[]"));
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markRead = (id) => {
    if (readIds.includes(id)) return;
    const next = [...readIds, id];
    setReadIds(next);
    localStorage.setItem(`notif_read_${ctx.userId}`, JSON.stringify(next));
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications & Announcements" description="Stay updated on memberships, books, seats, mock tests, and branch announcements" />
      {loading ? <LoadingState /> : notifs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-400">
          <Bell className="mx-auto mb-2 h-6 w-6" /> No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {notifs.map((n) => {
            const isRead = readIds.includes(n.id);
            return (
              <div key={n.id} className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${isRead ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/50"}`}>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                    <StatusBadge status={n.notification_type} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{new Date(n.published_at).toLocaleString()}</p>
                </div>
                {!isRead && (
                  <button onClick={() => markRead(n.id)} className="inline-flex shrink-0 items-center gap-1 rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    <Check className="h-3 w-3" /> Mark Read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
