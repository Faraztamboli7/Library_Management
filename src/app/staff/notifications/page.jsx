"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Megaphone, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStaffContext } from "@/components/StaffShell";
import { PageHeader, StatusBadge, Modal, LoadingState } from "@/components/ui";
export default function StaffNotificationsPage() {
    const { branchId, ctx } = useStaffContext();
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
        const [nRes, expM, ovBk, fineRes, reqRes] = await Promise.all([
            supabase.from("notifications").select("*").or(`branch_id.is.null,branch_id.eq.${branchId}`).order("published_at", { ascending: false }),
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
        setNotifs(nRes.data ?? []);
        setLoading(false);
    }, [branchId]);
    useEffect(() => {
        loadData();
    }, [loadData]);
    const publish = async (e) => {
        e.preventDefault();
        const supabase = createClient();
        await supabase.from("notifications").insert({
            branch_id: branchId,
            title: form.title,
            message: form.message,
            notification_type: "announcement",
            target_role_code: "student",
            sender_id: ctx?.userId,
            is_announcement: true,
        });
        setShowModal(false);
        setForm({ title: "", message: "" });
        loadData();
    };
    return (<div className="space-y-6">
      <PageHeader title="Branch Notifications" description="Automated branch alerts and announcements to branch students" actions={<button onClick={() => setShowModal(true)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4"/> Send Branch Announcement
          </button>}/>

      {alerts.length > 0 && (<div className="space-y-2">
          {alerts.map((msg, i) => (<div key={i} className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600"/> {msg}
            </div>))}
        </div>)}

      {loading ? <LoadingState /> : (<div className="space-y-3">
          {notifs.map((n) => (<div key={n.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <Megaphone className="mt-0.5 h-4 w-4 text-emerald-600"/>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">{n.title}</h3>
                  <StatusBadge status={n.notification_type}/>
                </div>
                <p className="mt-1 text-xs text-slate-600">{n.message}</p>
              </div>
            </div>))}
        </div>)}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Send Branch Announcement" maxWidth="max-w-md">
        <form onSubmit={publish} className="space-y-3 text-sm">
          <input required placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <textarea required rows={3} placeholder="Message *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2"/>
          <button type="submit" className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white">Send to Branch Students</button>
        </form>
      </Modal>
    </div>);
}
