"use client";

export async function triggerNotificationEvent(payload) {
  try {
    await fetch("/api/notifications/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking notification trigger
  }
}
