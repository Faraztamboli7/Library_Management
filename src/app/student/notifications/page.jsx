"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, CheckCheck } from "lucide-react";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";

export default function StudentNotificationsPage() {
  const router = useRouter();
  const { ctx } = useStudentContext();
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!ctx?.userId) return;
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=60", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNotifs(data.notifications ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [ctx?.userId]);

  useEffect(() => {
    loadData();
    const onUpdate = () => loadData();
    window.addEventListener("librarypro:notifications-updated", onUpdate);
    return () => window.removeEventListener("librarypro:notifications-updated", onUpdate);
  }, [loadData]);

  const markRead = async (id, e) => {
    e?.stopPropagation();
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await fetch("/api/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    window.dispatchEvent(new Event("librarypro:notifications-updated"));
  };

  const markAllRead = async () => {
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await fetch("/api/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    window.dispatchEvent(new Event("librarypro:notifications-updated"));
  };

  const unreadCount = notifs.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Announcements"
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EEEE] bg-white px-3.5 py-2 text-xs font-semibold text-[#005F5B] hover:bg-[#E6F4F2]"
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </button>
          ) : null
        }
      />
      {loading ? (
        <LoadingState />
      ) : notifs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#CBE6E2] bg-white p-10 text-center text-xs text-slate-400">
          <Bell className="mx-auto mb-2 h-6 w-6" /> No notifications yet.
        </div>
      ) : (
        <div className="space-y-3">
          {notifs.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.is_read) markRead(n.id);
                if (n.action_url && n.action_url !== "/student/notifications") {
                  router.push(n.action_url);
                }
              }}
              className={`flex cursor-pointer items-start justify-between gap-4 rounded-2xl border p-4 transition ${
                n.is_read
                  ? "border-[#E5EEEE] bg-white"
                  : "border-[#A8DCD5] bg-[#F0F8F8]/70"
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-rose-500" />}
                  <h3 className="text-sm font-bold text-[#101828]">{n.title}</h3>
                  <StatusBadge status={n.notification_type} />
                </div>
                <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {new Date(n.published_at).toLocaleString()}
                </p>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  onClick={(e) => markRead(n.id, e)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E5EEEE] bg-white px-3 py-1.5 text-xs font-semibold text-[#005F5B] hover:bg-[#E6F4F2]"
                >
                  <Check className="h-3.5 w-3.5" /> Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
