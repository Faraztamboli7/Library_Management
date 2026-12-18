-- ============================================================================
-- database/reset-test-db.sql
-- Reusable test-data reset script for the Library Management database.
--
-- SAFETY:
-- - Does NOT drop tables or alter any schema objects.
-- - Preserves all lookup/configuration data (roles, permissions, payment_methods,
--   branches, branch_settings, branch_timings, batches, membership_plans,
--   study_halls, seats, lockers, books, MPSC syllabus/tests) AND all Owner/Staff
--   accounts (public.users, public.staff, staff_branch_assignments, auth.users).
-- - Deletes student accounts, pending registration requests, and transactional
--   test records so you can test the student registration & approval workflow
--   from a clean state.
-- ============================================================================

BEGIN;

-- 1. Notifications & Audit Logs
DELETE FROM public.notification_webhook_logs;
DELETE FROM public.notification_recipients;
DELETE FROM public.notifications;
DELETE FROM public.audit_logs;

-- 2. MPSC Test Attempts & Answers
DELETE FROM public.student_answers;
DELETE FROM public.test_attempts;

-- 3. Lockers & Study Hall Allocations / Attendance
DELETE FROM public.locker_allocations;
UPDATE public.lockers
SET status = 'available'
WHERE status = 'occupied';

DELETE FROM public.seat_change_requests;
DELETE FROM public.seat_allocations;
DELETE FROM public.student_attendance;
UPDATE public.seats
SET current_status = 'available'
WHERE current_status IN ('occupied', 'reserved');

-- 4. Book Circulations, Reservations, Fines & Sales
DELETE FROM public.book_fines;
DELETE FROM public.book_reservations;
DELETE FROM public.book_circulations;
DELETE FROM public.book_sales;
UPDATE public.book_copies
SET availability_status = 'available'
WHERE availability_status IN ('issued', 'rented', 'reserved');

-- 5. Finance & Student Memberships
DELETE FROM public.refunds;
DELETE FROM public.payments;
DELETE FROM public.invoices;
DELETE FROM public.transactions;
DELETE FROM public.membership_history;
DELETE FROM public.memberships;

-- 6. Student Documents, Registration Requests & Students
DELETE FROM public.student_documents;
DELETE FROM public.student_registration_requests;
DELETE FROM public.students;

-- 7. Remove student-only app users and their auth.users accounts
--    (Strictly preserves all Owner and Staff users)
CREATE TEMP TABLE _test_student_users ON COMMIT DROP AS
SELECT u.id AS user_id, u.auth_user_id
FROM public.users u
WHERE NOT EXISTS (
  SELECT 1
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = u.id
    AND r.code IN ('owner', 'staff')
)
AND NOT EXISTS (
  SELECT 1
  FROM public.staff s
  WHERE s.user_id = u.id
);

DELETE FROM public.user_roles
WHERE user_id IN (SELECT user_id FROM _test_student_users);

DELETE FROM public.users
WHERE id IN (SELECT user_id FROM _test_student_users);

DELETE FROM auth.users
WHERE id IN (
  SELECT auth_user_id
  FROM _test_student_users
  WHERE auth_user_id IS NOT NULL
);

COMMIT;
