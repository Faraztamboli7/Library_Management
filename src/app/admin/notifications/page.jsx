"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Bell, Megaphone, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader, StatusBadge, Modal, LoadingState, StyledDropdown } from "@/components/ui";
export default function NotificationsPage() {
    const [notifications, setNotifications] = useState([]);
    const [branches, setBranches] = useState([]);
    const [alerts, setAlerts] = useState([]);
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
        const autoAlerts = [];
        if ((pendingRegRes.data ?? []).length > 0) {
            autoAlerts.push({ type: "Pending Approvals", message: `${pendingRegRes.data.length} student registration request(s) awaiting Owner approval.` });
        }
        if ((expMemRes.data ?? []).length > 0) {
            autoAlerts.push({ type: "Membership Expiry", message: `${expMemRes.data.length} membership(s) expiring within 7 days.` });
        }
        if ((overdueRes.data ?? []).length > 0) {
            autoAlerts.push({ type: "Overdue Books", message: `${overdueRes.data.length} book(s) past due date.` });
        }
        if ((expLockRes.data ?? []).length > 0) {
            autoAlerts.push({ type: "Locker Expiry", message: `${expLockRes.data.length} locker allocation(s) expiring within 7 days.` });
        }
        setAlerts(autoAlerts);
        setNotifications(notifRes.data ?? []);
        setBranches(brRes.data ?? []);
        setLoading(false);
    }, []);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const sendAnnouncement = async (e) => {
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
    return (<div className="notifications-management-page space-y-5">
      <PageHeader title="Notifications & Announcements" dashboardStyle actions={<button onClick={() => setShowModal(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#0b3d33] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#125548]">
            <Plus className="h-4 w-4"/> Create Announcement
          </button>}/>

      {alerts.length > 0 && (<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {alerts.map((a, i) => (<div key={i} className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"/>
              <div>
                <p className="font-bold">{a.type}</p>
                <p className="mt-0.5">{a.message}</p>
              </div>
            </div>))}
        </div>)}

      {loading ? (<LoadingState />) : (<div className="space-y-3">
          {notifications.length === 0 ? (<div className="rounded-2xl border border-dashed border-[#cbded7] bg-white p-10 text-center text-xs text-slate-500 shadow-[0_3px_14px_rgba(27,65,58,0.035)]">
              <Bell className="mx-auto mb-2 h-6 w-6 text-slate-400"/>
              No announcements published yet.
            </div>) : (notifications.map((n) => (<div key={n.id} className="notification-card flex items-start justify-between gap-4 rounded-2xl border border-[#dce8e4] bg-white p-4 shadow-[0_3px_14px_rgba(27,65,58,0.045)]">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-[#e2f1ec] p-2.5 text-[#0b6b57]">
                    <Megaphone className="h-4 w-4"/>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{n.title}</h3>
                      <StatusBadge status={n.notification_type}/>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Target: {n.target_role_code ?? "All"} · Branch: {n.branches?.code ?? "All Branches"} · {new Date(n.published_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>)))}
        </div>)}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Create Announcement" maxWidth="max-w-md" className="notification-modal">
        <form onSubmit={sendAnnouncement} className="notification-form space-y-4 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Message *</label>
            <textarea required rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Branch Scope</label>
              <StyledDropdown
                label="Branch Scope"
                value={form.branch_id}
                onChange={(value) => setForm({ ...form, branch_id: value })}
                className="w-full"
                options={[
                  { value: "", label: "All Branches" },
                  ...branches.map((branch) => ({ value: branch.id, label: branch.code })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Target Audience</label>
              <StyledDropdown
                label="Target Audience"
                value={form.target_role_code}
                onChange={(value) => setForm({ ...form, target_role_code: value })}
                className="w-full"
                options={[
                  { value: "student", label: "All Students" },
                  { value: "staff", label: "Staff" },
                  { value: "", label: "Everyone" },
                ]}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#0b3d33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#125548]">Publish</button>
          </div>
        </form>
      </Modal>
    </div>);
}
