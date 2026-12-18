"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QrCode, CreditCard, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui";
import { confirmTestScannerPayment, openRazorpayGateway } from "@/lib/razorpay-client";

export default function RazorpayScannerModal({ orderData, onClose, onPaid }) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    if (!orderData?.upiUri) {
      setQrDataUrl("");
      return undefined;
    }
    QRCode.toDataURL(orderData.upiUri, {
      width: 220,
      margin: 2,
      color: { dark: "#0B3D33", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [orderData]);

  if (!orderData) return null;

  const isLiveRazorpay = orderData.mode === "razorpay" && Boolean(orderData.keyId);

  const handleOpenRazorpay = async () => {
    setBusy(true);
    setError("");
    const result = await openRazorpayGateway({
      orderData,
      onSuccess: (receipt) => {
        setBusy(false);
        onPaid?.(receipt);
      },
      onError: (errMsg) => {
        setBusy(false);
        setError(errMsg);
      },
    });
    if (result?.cancelled) {
      setBusy(false);
    }
  };

  const handleConfirmTestPayment = async () => {
    setBusy(true);
    setError("");
    try {
      const receipt = await confirmTestScannerPayment(orderData);
      onPaid?.(receipt);
    } catch (err) {
      setError(err?.message || "Could not confirm payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!orderData} onClose={() => { if (!busy) onClose(); }} title="Scan & Pay via Razorpay" maxWidth="max-w-md">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-[#dce8e4] bg-[#f7fbf9] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Purpose</span>
            <strong className="text-right text-slate-900">{orderData.description}</strong>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-500">Amount Payable</span>
            <strong className="text-base font-bold text-[#0B3D33]">
              ₹{Number(orderData.amountInr).toLocaleString("en-IN")}
            </strong>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-500">Order ID</span>
            <span className="font-mono text-[11px] text-slate-600">{orderData.orderId}</span>
          </div>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F2] px-3 py-1 text-[11px] font-semibold text-[#0B3D33]">
            <QrCode className="h-3.5 w-3.5" />
            {isLiveRazorpay ? "Razorpay UPI QR Scanner" : "UPI QR Scanner (Test Mode)"}
          </div>

          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="UPI Payment QR Scanner"
              className="mt-1 h-52 w-52 rounded-xl border border-slate-200 p-2"
            />
          ) : (
            <div className="mt-1 flex h-52 w-52 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
              Generating QR...
            </div>
          )}

          <p className="mt-3 text-[11px] text-slate-500">
            Scan using GPay, PhonePe, Paytm, or any UPI app. Your receipt will be generated only after payment confirmation.
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </p>
        )}

        <div className="space-y-2">
          {isLiveRazorpay ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleOpenRazorpay}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D33] py-3 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {busy ? "Waiting for Razorpay..." : "Pay via Razorpay Gateway (UPI / Card / Netbanking)"}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmTestPayment}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D33] py-3 text-xs font-semibold text-white transition hover:bg-[#125548] disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {busy ? "Confirming Payment..." : "Confirm Scan & Complete Payment"}
            </button>
          )}
        </div>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Receipt is unlocked only after payment is verified.
        </p>
      </div>
    </Modal>
  );
}
