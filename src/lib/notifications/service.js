import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publishRealtimeNotification } from "./realtime-bus";
import { dispatchExternalWebhooks } from "./webhooks";

const VALID_DB_TYPES = new Set([
  "announcement",
  "fee_due",
  "book_due",
  "seat_alert",
  "test_alert",
  "system",
]);

const EVENT_TO_DB_TYPE = {
  registration_submitted: "system",
  registration_approved: "system",
  registration_rejected: "system",
  membership_renewed: "fee_due",
  membership_expiring: "fee_due",
  seat_booked: "seat_alert",
  seat_change_requested: "seat_alert",
  seat_change_approved: "seat_alert",
  seat_change_rejected: "seat_alert",
  attendance_checkin: "system",
  attendance_checkout: "system",
  book_issued: "book_due",
  book_returned: "book_due",
  book_overdue: "book_due",
  book_low_stock: "system",
  payment_received: "fee_due",
  fine_imposed: "fee_due",
  fine_paid: "fee_due",
  locker_requested: "system",
  locker_allocated: "system",
  locker_vacated: "system",
  study_material_added: "announcement",
  mock_test_published: "test_alert",
  mock_test_submitted: "test_alert",
  staff_updated: "system",
  branch_activity: "system",
  announcement: "announcement",
};

const ROLE_DEFAULT_ROUTES = {
  owner: {
    registration_submitted: "/admin/students",
    book_issued: "/admin/books",
    book_returned: "/admin/books",
    book_overdue: "/admin/books",
    book_low_stock: "/admin/books",
    payment_received: "/admin/finance",
    fine_imposed: "/admin/finance",
    membership_renewed: "/admin/memberships",
    membership_expiring: "/admin/memberships",
    seat_booked: "/admin/study-halls",
    seat_change_requested: "/admin/study-halls",
    locker_allocated: "/admin/lockers",
    staff_updated: "/admin/branches",
    branch_activity: "/admin/branches",
    default: "/admin/notifications",
  },
  staff: {
    registration_approved: "/staff/students",
    registration_rejected: "/staff/students",
    book_issued: "/staff/books",
    book_returned: "/staff/books",
    book_overdue: "/staff/books",
    book_low_stock: "/staff/books",
    payment_received: "/staff/payments",
    fine_imposed: "/staff/payments",
    membership_renewed: "/staff/memberships",
    seat_booked: "/staff/study-halls",
    seat_change_requested: "/staff/study-halls",
    attendance_checkin: "/staff/attendance",
    locker_requested: "/staff/lockers",
    locker_allocated: "/staff/lockers",
    mock_test_submitted: "/staff/reports",
    default: "/staff/notifications",
  },
  student: {
    registration_approved: "/student",
    registration_rejected: "/login",
    membership_renewed: "/student/membership",
    membership_expiring: "/student/membership",
    seat_booked: "/student/seat-booking",
    seat_change_approved: "/student/seat-booking",
    seat_change_rejected: "/student/seat-booking",
    attendance_checkin: "/student/attendance",
    attendance_checkout: "/student/attendance",
    book_issued: "/student/issued-books",
    book_returned: "/student/issued-books",
    book_overdue: "/student/issued-books",
    payment_received: "/student/payments",
    fine_imposed: "/student/payments",
    fine_paid: "/student/payments",
    locker_allocated: "/student/locker",
    locker_vacated: "/student/locker",
    study_material_added: "/student/study-materials",
    mock_test_published: "/student/mock-tests",
    mock_test_submitted: "/student/performance",
    announcement: "/student/notifications",
    default: "/student/notifications",
  },
};

export function resolveNotificationLink(roleCode, eventType) {
  const roleMap = ROLE_DEFAULT_ROUTES[roleCode] ?? ROLE_DEFAULT_ROUTES.student;
  return roleMap[eventType] ?? roleMap.default;
}

export function createServiceAdmin(fallbackClient = null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return fallbackClient;
}

async function resolveTargetUserIds(admin, { targetRoleCode, branchId, targetUserIds }) {
  const resolved = new Set((targetUserIds ?? []).filter(Boolean));
  if (resolved.size > 0 && !targetRoleCode) {
    return Array.from(resolved);
  }

  if (targetRoleCode === "owner") {
    const { data } = await admin
      .from("user_roles")
      .select("user_id, roles!inner(code)")
      .eq("roles.code", "owner");
    (data ?? []).forEach((row) => row.user_id && resolved.add(row.user_id));
  } else if (targetRoleCode === "staff") {
    let query = admin
      .from("staff")
      .select("user_id")
      .eq("employment_status", "active")
      .is("deleted_at", null);
    if (branchId) query = query.eq("branch_id", branchId);
    const { data } = await query;
    (data ?? []).forEach((row) => row.user_id && resolved.add(row.user_id));
  } else if (targetRoleCode === "student") {
    let query = admin
      .from("students")
      .select("user_id")
      .eq("status", "approved")
      .is("deleted_at", null);
    if (branchId) query = query.eq("branch_id", branchId);
    const { data } = await query;
    (data ?? []).forEach((row) => row.user_id && resolved.add(row.user_id));
  }

  return Array.from(resolved);
}

const recentDedupeCache = new Map();

function isDuplicateEvent(dedupeKey) {
  if (!dedupeKey) return false;
  const now = Date.now();
  for (const [k, ts] of recentDedupeCache.entries()) {
    if (now - ts > 5 * 60 * 1000) recentDedupeCache.delete(k);
  }
  const existing = recentDedupeCache.get(dedupeKey);
  if (existing && now - existing < 5 * 60 * 1000) {
    return true;
  }
  recentDedupeCache.set(dedupeKey, now);
  return false;
}

export async function dispatchNotificationEvent({
  eventType = "system",
  title,
  message,
  branchId = null,
  targetRoleCode = null,
  targetUserIds = [],
  senderId = null,
  isAnnouncement = false,
  dedupeKey = null,
  metadata = {},
  clientOverride = null,
}) {
  const admin = createServiceAdmin(clientOverride);
  if (!admin || !title || !message) {
    return { skipped: true, reason: "missing_config_or_payload" };
  }

  const computedDedupe =
    dedupeKey || `${eventType}:${targetRoleCode || "direct"}:${branchId || "all"}:${title}`;
  if (isDuplicateEvent(computedDedupe)) {
    return { skipped: true, reason: "duplicate_suppressed" };
  }

  const dbType = VALID_DB_TYPES.has(eventType)
    ? eventType
    : EVENT_TO_DB_TYPE[eventType] ?? "system";

  // Check DB for recent identical notification within 2 minutes to avoid duplicates across instances
  const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  let dupQuery = admin
    .from("notifications")
    .select("id")
    .eq("title", title.slice(0, 200))
    .eq("message", message)
    .gte("created_at", twoMinsAgo)
    .limit(1);
  if (branchId) dupQuery = dupQuery.eq("branch_id", branchId);
  if (targetRoleCode) dupQuery = dupQuery.eq("target_role_code", targetRoleCode);
  const { data: existingDup } = await dupQuery;
  if ((existingDup ?? []).length > 0) {
    return { skipped: true, reason: "db_duplicate_suppressed" };
  }

  const { data: inserted, error: insertError } = await admin
    .from("notifications")
    .insert({
      branch_id: branchId || null,
      title: title.slice(0, 200),
      message,
      notification_type: dbType,
      target_role_code: targetRoleCode || null,
      sender_id: senderId || null,
      is_announcement: Boolean(isAnnouncement),
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    console.error("Failed to insert notification:", insertError?.message);
    return { error: insertError?.message ?? "Failed to create notification" };
  }

  const recipientUserIds = await resolveTargetUserIds(admin, {
    targetRoleCode,
    branchId,
    targetUserIds,
  });

  if (recipientUserIds.length > 0) {
    const recipientRows = recipientUserIds.map((uid) => ({
      notification_id: inserted.id,
      user_id: uid,
      is_read: false,
    }));
    await admin
      .from("notification_recipients")
      .upsert(recipientRows, { onConflict: "notification_id,user_id", ignoreDuplicates: true });
  }

  const actionUrl = resolveNotificationLink(targetRoleCode || "student", eventType);

  publishRealtimeNotification({
    id: inserted.id,
    title: inserted.title,
    message: inserted.message,
    notification_type: inserted.notification_type,
    eventType,
    target_role_code: inserted.target_role_code,
    branch_id: inserted.branch_id,
    published_at: inserted.published_at,
    recipientUserIds,
    actionUrl,
  });

  await dispatchExternalWebhooks(admin, {
    notificationId: inserted.id,
    eventType,
    title: inserted.title,
    message: inserted.message,
    branchId: inserted.branch_id,
    targetRoleCode: inserted.target_role_code,
    senderId,
    metadata,
    publishedAt: inserted.published_at,
  });

  return { notification: inserted, recipientCount: recipientUserIds.length };
}
