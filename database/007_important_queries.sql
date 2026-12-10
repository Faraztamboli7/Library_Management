-- ============================================================================
-- 007_important_queries.sql
-- Production SQL Queries for Dashboard, Seats, Books, Memberships, Attendance & Finance
-- ============================================================================

-- 1. OWNER MULTI-BRANCH DASHBOARD SUMMARY (CTE-based to avoid join fan-out)
WITH student_stats AS (
  SELECT branch_id,
    COUNT(*) FILTER (WHERE status = 'approved') AS approved_students,
    COUNT(*) FILTER (WHERE status = 'pending') AS pending_registrations
  FROM public.students WHERE deleted_at IS NULL GROUP BY branch_id
),
seat_stats AS (
  SELECT branch_id,
    COUNT(*) AS total_seats,
    COUNT(*) FILTER (WHERE current_status = 'occupied') AS occupied_seats
  FROM public.seats WHERE deleted_at IS NULL GROUP BY branch_id
),
book_stats AS (
  SELECT branch_id,
    COUNT(*) FILTER (WHERE availability_status = 'available') AS available_books
  FROM public.book_copies WHERE deleted_at IS NULL GROUP BY branch_id
),
rev_stats AS (
  SELECT branch_id, COALESCE(SUM(amount), 0) AS total_revenue
  FROM public.payments WHERE status = 'completed' GROUP BY branch_id
)
SELECT
  b.id AS branch_id,
  b.code AS branch_code,
  b.name AS branch_name,
  COALESCE(ss.approved_students, 0) AS approved_students,
  COALESCE(ss.pending_registrations, 0) AS pending_registrations,
  COALESCE(st.total_seats, 0) AS total_seats,
  COALESCE(st.occupied_seats, 0) AS occupied_seats,
  COALESCE(bs.available_books, 0) AS available_books,
  COALESCE(rs.total_revenue, 0) AS total_revenue
FROM public.branches b
LEFT JOIN student_stats ss ON ss.branch_id = b.id
LEFT JOIN seat_stats st ON st.branch_id = b.id
LEFT JOIN book_stats bs ON bs.branch_id = b.id
LEFT JOIN rev_stats rs ON rs.branch_id = b.id
WHERE b.deleted_at IS NULL
ORDER BY b.code;

-- 2. SEATS: AVAILABLE SEATS IN A BRANCH FOR A DATE RANGE (PREVENTS DOUBLE BOOKING)
SELECT
  sh.name AS study_hall_name,
  se.id AS seat_id,
  se.seat_number,
  se.seat_type,
  se.current_status
FROM public.seats se
JOIN public.study_halls sh ON sh.id = se.study_hall_id
WHERE se.branch_id = '22222222-2222-2222-2222-222222222201'
  AND se.is_active = TRUE
  AND se.deleted_at IS NULL
  AND se.current_status <> 'maintenance'
  AND NOT EXISTS (
    SELECT 1
    FROM public.seat_allocations sa
    WHERE sa.seat_id = se.id
      AND sa.status IN ('booked', 'active')
      AND daterange(sa.start_date, sa.end_date, '[]') && daterange('2026-12-10', '2026-12-31', '[]')
  )
ORDER BY sh.name, se.seat_number;

-- 3. BOOKS: BRANCH-WISE BOOK STOCK & OVERDUE CIRCULATIONS
SELECT
  b.code AS branch_code,
  bk.title,
  bk.isbn,
  COUNT(bc.id) AS total_copies,
  COUNT(bc.id) FILTER (WHERE bc.availability_status = 'available') AS available_copies,
  COUNT(bc.id) FILTER (WHERE bc.availability_status = 'issued') AS issued_copies
FROM public.book_copies bc
JOIN public.branches b ON b.id = bc.branch_id
JOIN public.books bk ON bk.id = bc.book_id
WHERE bc.deleted_at IS NULL
GROUP BY b.code, bk.title, bk.isbn
ORDER BY b.code, bk.title;

-- Overdue books list
SELECT
  b.code AS branch_code,
  u.full_name AS student_name,
  u.phone,
  bk.title AS book_title,
  bc.barcode,
  circ.due_date,
  (CURRENT_DATE - circ.due_date) AS days_overdue
FROM public.book_circulations circ
JOIN public.branches b ON b.id = circ.branch_id
JOIN public.students st ON st.id = circ.student_id
JOIN public.users u ON u.id = st.user_id
JOIN public.book_copies bc ON bc.id = circ.book_copy_id
JOIN public.books bk ON bk.id = bc.book_id
WHERE circ.status IN ('issued', 'overdue')
  AND circ.due_date < CURRENT_DATE
ORDER BY days_overdue DESC;

-- 4. MEMBERSHIPS: EXPIRING WITHIN NEXT 7 DAYS
SELECT
  b.code AS branch_code,
  st.enrollment_no,
  u.full_name,
  u.phone,
  mp.name AS plan_name,
  m.end_date,
  (m.end_date - CURRENT_DATE) AS days_remaining
FROM public.memberships m
JOIN public.branches b ON b.id = m.branch_id
JOIN public.students st ON st.id = m.student_id
JOIN public.users u ON u.id = st.user_id
JOIN public.membership_plans mp ON mp.id = m.plan_id
WHERE m.status = 'active'
  AND m.end_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + 7)
ORDER BY m.end_date ASC;

-- 5. ATTENDANCE: CURRENTLY CHECKED-IN STUDENTS IN A BRANCH
SELECT
  b.code AS branch_code,
  st.enrollment_no,
  u.full_name,
  se.seat_number,
  sa.check_in_at,
  sa.check_in_method
FROM public.student_attendance sa
JOIN public.branches b ON b.id = sa.branch_id
JOIN public.students st ON st.id = sa.student_id
JOIN public.users u ON u.id = st.user_id
LEFT JOIN public.seats se ON se.id = sa.seat_id
WHERE sa.attendance_date = CURRENT_DATE
  AND sa.status = 'checked_in'
ORDER BY sa.check_in_at DESC;

-- 6. FINANCE: BRANCH-WISE MONTHLY REVENUE VS EXPENSES (NET PROFIT)
WITH rev AS (
  SELECT branch_id, DATE_TRUNC('month', paid_at)::date AS month, SUM(amount) AS total_revenue
  FROM public.payments
  WHERE status = 'completed'
  GROUP BY branch_id, DATE_TRUNC('month', paid_at)::date
),
exp AS (
  SELECT branch_id, DATE_TRUNC('month', expense_date)::date AS month, SUM(amount) AS total_expenses
  FROM public.expenses
  GROUP BY branch_id, DATE_TRUNC('month', expense_date)::date
)
SELECT
  b.code AS branch_code,
  COALESCE(rev.month, exp.month) AS month,
  COALESCE(rev.total_revenue, 0) AS total_revenue,
  COALESCE(exp.total_expenses, 0) AS total_expenses,
  COALESCE(rev.total_revenue, 0) - COALESCE(exp.total_expenses, 0) AS net_profit
FROM public.branches b
LEFT JOIN rev ON rev.branch_id = b.id
LEFT JOIN exp ON exp.branch_id = b.id AND exp.month = rev.month
WHERE COALESCE(rev.month, exp.month) IS NOT NULL
ORDER BY b.code, month DESC;
