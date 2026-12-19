export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function createPaymentOrder({
  paymentFor,
  referenceId,
  target_type,
  membership_id,
  student_id,
  amount,
  action = "purchase",
}) {
  const resolvedTarget = paymentFor || target_type;
  const resolvedReference = referenceId || membership_id;
  const orderRes = await fetch("/api/student/razorpay/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      paymentFor: resolvedTarget,
      referenceId: resolvedReference,
      target_type: resolvedTarget,
      membership_id: resolvedReference,
      student_id,
      amount,
      action,
    }),
  });
  const orderData = await orderRes.json();
  if (!orderRes.ok) {
    throw new Error(orderData.error || "Could not create Razorpay payment order.");
  }
  return orderData;
}

export async function openRazorpayGateway({ orderData, onSuccess, onError }) {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    const message = "Could not load Razorpay Checkout. Check your internet connection and try again.";
    onError?.(message);
    return { error: message };
  }

  return new Promise((resolve) => {
    const rzp = new window.Razorpay({
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency,
      name: "Sahyadri Library",
      description: orderData.description,
      order_id: orderData.orderId,
      prefill: orderData.prefill,
      theme: { color: "#0B3D33" },
      config: {
        display: {
          blocks: {
            upi_qr: {
              name: "Scan QR & Pay (UPI)",
              instruments: [{ method: "upi", flows: ["qr", "collect", "intent"] }],
            },
          },
          sequence: ["block.upi_qr"],
          preferences: { show_default_blocks: true },
        },
      },
      modal: {
        ondismiss: () => resolve({ cancelled: true }),
      },
      handler: async (response) => {
        try {
          const verifyRes = await fetch("/api/student/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            throw new Error(verifyData.error || "Payment verification failed.");
          }
          const receipt = {
            verified: true,
            paymentId: response.razorpay_payment_id,
            orderId: response.razorpay_order_id,
            amount: orderData.amountInr,
            description: orderData.description,
            outcomeSummary: verifyData.outcomeSummary,
            payment: verifyData.payment,
            paidAt: verifyData.payment?.paid_at || new Date().toISOString(),
          };
          onSuccess?.(receipt);
          resolve({ verified: true, receipt });
        } catch (err) {
          const message = err?.message || "Payment verification failed.";
          onError?.(message);
          resolve({ error: message });
        }
      },
    });

    rzp.on("payment.failed", (resp) => {
      const message = resp?.error?.description || "Payment failed. Please try again.";
      onError?.(message);
      resolve({ error: message });
    });

    rzp.open();
  });
}

export async function confirmTestScannerPayment(orderData) {
  const paymentId = `pay_qr_${Date.now()}`;
  const verifyRes = await fetch("/api/student/razorpay/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      razorpay_order_id: orderData.orderId,
      razorpay_payment_id: paymentId,
      testMode: true,
      paymentFor: orderData.paymentFor,
      referenceId: orderData.referenceId,
      amountInr: orderData.amountInr,
      action: orderData.action,
      description: orderData.description,
    }),
  });
  const verifyData = await verifyRes.json();
  if (!verifyRes.ok) {
    throw new Error(verifyData.error || "Payment confirmation failed.");
  }
  return {
    verified: true,
    paymentId,
    orderId: orderData.orderId,
    amount: orderData.amountInr,
    description: orderData.description,
    outcomeSummary: verifyData.outcomeSummary,
    payment: verifyData.payment,
    paidAt: verifyData.payment?.paid_at || new Date().toISOString(),
  };
}
