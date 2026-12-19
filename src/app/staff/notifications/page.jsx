"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Megaphone, AlertTriangle, Check, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { triggerNotificationEvent } from "@/lib/notifications/client";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";

export default function StaffNotificationsPage() {
    const router = useRouter();
    const { branchId } = useStaffContext();
    const [notifs, setNotifs] = useState([]);
    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState({ title: "", message: "" });
    const loadData = useCallback(async () => {
        if (!branchId)
            return;
        setLoading(true);
        const supabase = createClient();
        const today = new Date().toISOString().slice(0, 10);
        const next7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        try {
            const [apiRes, expM, ovBk, fineRes, reqRes] = await Promise.all([
                fetch("/api/notifications?limit=60", { cache: "no-store" })
                    .then((response) => response.ok ? response.json() : { notifications: [] })
                    .catch(() => ({ notifications: [] })),
                supabase.from("memberships").select("id").eq("branch_id", branchId).eq("status", "active").lte("end_date", next7),
                supabase.from("book_circulations").select("id").eq("branch_id", branchId).eq("status", "issued").lt("due_date", today),
                supabase.from("book_fines").select("id").eq("branch_id", branchId).eq("status", "unpaid"),
                supabase.from("seat_change_requests").select("id").eq("branch_id", branchId).eq("status", "pending"),
            ]);
            const list = [];
            if ((expM.data ?? []).length)
                list.push(`${expM.data.length} membership(s) expiring within 7 days.`);
            if ((ovBk.data ?? []).length)
                list.push(`${ovBk.data.length} overdue book(s) need return follow-up.`);
            if ((fineRes.data ?? []).length)
                list.push(`${fineRes.data.length} unpaid book fine(s) pending.`);
            if ((reqRes.data ?? []).length)
                list.push(`${reqRes.data.length} pending seat change request(s).`);
            setAlerts(list);
            setNotifs(Array.isArray(apiRes.notifications) ? apiRes.notifications : []);
        } finally {
            setLoading(false);
        }
    }, [branchId]);
    useEffect(() => {
        loadData();
        const onUpdate = () => loadData();
        window.addEventListener("librarypro:notifications-updated", onUpdate);
        return () => window.removeEventListener("librarypro:notifications-updated", onUpdate);
    }, [loadData]);
    const markRead = async (id, e) => {
        e?.stopPropagation();
        setNotifs((prev) => prev.map((notification) => notification.id === id ? { ...notification, is_read: true } : notification));
        await fetch("/api/notifications/read", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ notificationId: id }),
        });
        window.dispatchEvent(new Event("librarypro:notifications-updated"));
    };
    const markAllRead = async () => {
        setNotifs((prev) => prev.map((notification) => ({ ...notification, is_read: true })));
        await fetch("/api/notifications/read", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ markAll: true }),
        });
        window.dispatchEvent(new Event("librarypro:notifications-updated"));
    };
    const publish = async (e) => {
        e.preventDefault();
        await triggerNotificationEvent({
            eventType: "announcement",
            title: form.title,
            message: form.message,
            branchId,
            targetRoleCode: "student",
            isAnnouncement: true,
        });
        setShowModal(false);
        setForm({ title: "", message: "" });
        window.dispatchEvent(new Event("librarypro:notifications-updated"));
        loadData();
    };
    const unreadCount = notifs.filter((notification) => !notification.is_read).length;
    return (<div className="space-y-6">
      <PageHeader title="Notifications" description="Automated alerts and announcements to students" actions={<div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EEEE] bg-white px-3.5 py-2 text-xs font-semibold text-[#005F5B] hover:bg-[#E6F4F2]"><CheckCheck className="h-4 w-4"/> Mark All Read</button>}
            <button onClick={() => setShowModal(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#005F5B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004A47]">
              <Plus className="h-4 w-4"/> Send Branch Announcement
            </button>
          </div>}/>

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((msg, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" /> {msg}
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-3">
          {notifs.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <Megaphone className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">No notifications</p>
              <p className="mt-1 text-xs text-slate-400">New alerts and announcements will appear here.</p>
            </div>
          )}
          {notifs.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.is_read) markRead(n.id);
                router.push(n.action_url || "/staff");
              }}
              className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 transition ${
                n.is_read
                  ? "border-[#E5EEEE] bg-white"
                  : "border-[#A8DCD5] bg-[#F0F8F8]/70"
              }`}
            >
              <div className="flex items-start gap-3">
                <Megaphone className="mt-0.5 h-4 w-4 text-[#005F5B]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-rose-500" />}
                    <h3 className="text-sm font-bold text-[#101828]">{n.title}</h3>
                    <StatusBadge status={n.notification_type} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {n.published_at ? new Date(n.published_at).toLocaleString() : "Recently"}
                  </p>
                </div>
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

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Send Branch Announcement"
        maxWidth="max-w-md"
      >
        <form onSubmit={publish} className="space-y-3 text-sm">
          <input required placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <textarea required rows={3} placeholder="Message *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <button type="submit" className="w-full rounded-lg bg-[#005F5B] py-2 text-xs font-semibold text-white hover:bg-[#004A47]">Send to Branch Students</button>
        </form>
      </Modal>
    </div>
  );
}
