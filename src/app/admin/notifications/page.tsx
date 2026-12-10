"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Bell, Megaphone, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<{ type: string; message: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: "", message: "", branch_id: "", target_role_code: "student", is_announcement: true });

  const loadData = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const next7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    const [notifRes, brRes, expMemRes, overdueRes, pendingRegRes, expLockRes] = await Promise.all([
      supabase.from("notifications").select("*, branches(code)").order("published_at", { ascending: false }),
      supabase.from("branches").select("id, code, name").is("deleted_at", null),
      supabase.from("memberships").select("id, end_date, students(users(full_name))").eq("status", "active").lte("end_date", next7),
      supabase.from("book_circulations").select("id, due_date, students(users(full_name))").eq("status", "issued").lt("due_date", today),
      supabase.from("student_registration_requests").select("id").eq("status", "pending"),
      supabase.from("locker_allocations").select("id, end_date").eq("status", "active").lte("end_date", next7),
    ]);

    const autoAlerts: { type: string; message: string }[] = [];
    if ((pendingRegRes.data ?? []).length > 0) {
      autoAlerts.push({ type: "Pending Approvals", message: `${pendingRegRes.data!.length} student registration request(s) awaiting Owner approval.` });
    }
    if ((expMemRes.data ?? []).length > 0) {
      autoAlerts.push({ type: "Membership Expiry", message: `${expMemRes.data!.length} membership(s) expiring within 7 days.` });
    }
    if ((overdueRes.data ?? []).length > 0) {
      autoAlerts.push({ type: "Overdue Books", message: `${overdueRes.data!.length} book(s) past due date.` });
    }
    if ((expLockRes.data ?? []).length > 0) {
      autoAlerts.push({ type: "Locker Expiry", message: `${expLockRes.data!.length} locker allocation(s) expiring within 7 days.` });
    }

    setAlerts(autoAlerts);
    setNotifications(notifRes.data ?? []);
    setBranches(brRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const { data: ownerRow } = await supabase.from("users").select("id").eq("email", "owner@sahyadrilibrary.in").single();
    const { data: created } = await supabase
      .from("notifications")
      .insert({
        branch_id: form.branch_id || null,
        title: form.title,
        message: form.message,
        notification_type: "announcement",
        target_role_code: form.target_role_code || null,
        sender_id: ownerRow?.id,
        is_announcement: true,
      })
      .select()
      .single();

    if (created) {
      await logAudit({ branchId: form.branch_id || null, action: "INSERT", tableName: "notifications", recordId: created.id });
    }
    setShowModal(false);
    setForm({ title: "", message: "", branch_id: "", target_role_code: "student", is_announcement: true });
    loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Announcements"
        description="Automated system alerts and targeted announcements for Students, Staff, and Branches"
        actions={
          <button onClick={() => setShowModal(true)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Create Announcement
          </button>
        }
      />

      {alerts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {alerts.map((a, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">{a.type}</p>
                <p className="mt-0.5">{a.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              <Bell className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              No announcements published yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                    <Megaphone className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                      <StatusBadge status={n.notification_type} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Target: {n.target_role_code ?? "All"} · Branch: {n.branches?.code ?? "All Branches"} · {new Date(n.published_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Create Announcement" maxWidth="max-w-md">
        <form onSubmit={sendAnnouncement} className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Message *</label>
            <textarea required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Branch Scope</label>
              <select value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="">All Branches</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Target Audience</label>
              <select value={form.target_role_code} onChange={(e) => setForm({ ...form, target_role_code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="student">All Students</option>
                <option value="staff">Staff</option>
                <option value="">Everyone</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Publish</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
