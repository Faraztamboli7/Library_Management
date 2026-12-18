"use client";

import React from "react";
import { CheckCircle2, Printer } from "lucide-react";
import { Modal, StatusBadge } from "@/components/ui";
import { exportToPDF } from "@/lib/export";

export default function PaymentSuccessModal({ receipt, studentName, onClose }) {
  if (!receipt) return null;

  const formattedDate = new Date(receipt.paidAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const downloadReceipt = () => {
    exportToPDF(
      "Sahyadri Library - Payment Receipt",
      `receipt_${receipt.paymentId}`,
      ["Transaction ID", "Order ID", "Student", "Description", "Amount (INR)", "Date", "Status"],
      [[
        receipt.paymentId,
        receipt.orderId,
        studentName || "Student",
        receipt.description,
        receipt.amount,
        receipt.paidAt.slice(0, 10),
        "completed",
      ]]
    );
  };

  return (
    <Modal open={!!receipt} onClose={onClose} title="Payment Confirmed" maxWidth="max-w-md">
      <div className="space-y-4 text-xs">
        <div className="flex flex-col items-center rounded-xl bg-emerald-50 p-5 text-center">
          <CheckCircle2 className="h-11 w-11 text-emerald-600" />
          <p className="mt-2 text-lg font-bold text-slate-900">
            ₹{Number(receipt.amount).toLocaleString("en-IN")} Paid
          </p>
          <p className="mt-1 text-slate-600">{receipt.outcomeSummary || receipt.description}</p>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Transaction ID</span>
            <strong className="font-mono text-slate-900">{receipt.paymentId}</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Purpose</span>
            <strong className="text-right text-slate-900">{receipt.description}</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Paid On</span>
            <strong className="text-slate-900">{formattedDate}</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Status</span>
            <StatusBadge status="completed" />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {(receipt.verified || receipt.payment?.status === "completed") && (
            <button
              type="button"
              onClick={downloadReceipt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print / Download Receipt
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0B3D33] px-4 py-2 font-semibold text-white hover:bg-[#125548]"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
