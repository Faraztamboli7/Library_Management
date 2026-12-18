"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useStudentContext } from "@/components/StudentShell";
import { PageHeader, StatusBadge, LoadingState } from "@/components/ui";
import { createPaymentOrder } from "@/lib/razorpay-client";
import RazorpayScannerModal from "@/components/RazorpayScannerModal";
import PaymentSuccessModal from "@/components/PaymentSuccessModal";

export default function StudentLockerPage() {
  const { ctx } = useStudentContext();
  const [lockers, setLockers] = useState([]);
  const [myAllocations, setMyAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [payingLockerId, setPayingLockerId] = useState(null);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    if (!ctx?.studentId) return;
    setLoading(true);
    const supabase = createClient();
    const [lkRes, alRes] = await Promise.all([
      supabase.from("lockers").select("*").eq("branch_id", ctx.branchId).is("deleted_at", null).order("locker_number"),
      supabase.from("locker_allocations").select("*, lockers(locker_number, monthly_fee, size)").eq("student_id", ctx.studentId).order("created_at", { ascending: false }),
    ]);
    setLockers(lkRes.data ?? []);
    setMyAllocations(alRes.data ?? []);
    setLoading(false);
  }, [ctx]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const requestLocker = async (locker) => {
    setMsg("");
    setPayingLockerId(locker.id);
    try {
      const orderData = await createPaymentOrder({
        paymentFor: "locker",
        referenceId: locker.id,
      });
      setPendingOrder({ ...orderData, lockerNumber: locker.locker_number });
    } catch (err) {
      setMsg(err?.message || "Could not start payment.");
    } finally {
      setPayingLockerId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Locker Facility" description="View available lockers in your branch, request allocation, and track your locker period" />
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">{msg}</div>}

      {loading ? <LoadingState /> : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Branch Lockers</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {lockers.map((l) => (
                <div key={l.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 font-bold"><Lock className="h-3.5 w-3.5" /> {l.locker_number}</span>
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="mt-1 text-slate-500">{l.size} · ₹{l.monthly_fee}/mo</p>
                  {l.status === "available" && (
                    <button onClick={() => requestLocker(l)} disabled={payingLockerId === l.id} className="mt-2 w-full rounded bg-[#005F5B] py-1 font-semibold text-white hover:bg-[#004A47] disabled:opacity-50">
                      {payingLockerId === l.id ? "Opening Razorpay..." : `Pay ₹${l.monthly_fee} & Book`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-slate-900">My Locker History</h2>
            {myAllocations.length === 0 ? <p className="text-slate-400">No locker allocations yet.</p> : myAllocations.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded border border-slate-200 p-3">
                <div>
                  <p className="font-semibold">Locker {a.lockers?.locker_number} (₹{a.lockers?.monthly_fee}/mo)</p>
                  <p className="text-slate-500">{a.start_date} → {a.end_date}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <RazorpayScannerModal
        orderData={pendingOrder}
        onClose={() => setPendingOrder(null)}
        onPaid={async (confirmedReceipt) => {
          const lockerNum = pendingOrder?.lockerNumber;
          setPendingOrder(null);
          setReceipt(confirmedReceipt);
          if (lockerNum) {
            setMsg(`Locker ${lockerNum} booked! Contact your Librarian for key handover.`);
          }
          await loadData();
        }}
      />

      <PaymentSuccessModal
        receipt={receipt}
        studentName={ctx?.fullName}
        onClose={() => setReceipt(null)}
      />
    </div>
  );
}
