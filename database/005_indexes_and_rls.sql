-- ============================================================================
-- 005_indexes_and_rls.sql
-- Performance Indexes + Role-Based & Branch-Isolated Row Level Security (RLS)
-- ============================================================================

-- ============================================================================
-- INDEXES FOR FOREIGN KEYS & BRANCH-WISE QUERIES
-- ============================================================================
CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX idx_branches_owner ON public.branches(owner_id);
CREATE INDEX idx_staff_branch ON public.staff(primary_branch_id);
CREATE INDEX idx_staff_assign_staff_branch ON public.staff_branch_assignments(staff_id, branch_id) WHERE is_active = TRUE;
CREATE INDEX idx_staff_attendance_branch_date ON public.staff_attendance(branch_id, attendance_date);
CREATE INDEX idx_students_branch_status ON public.students(branch_id, status);
CREATE INDEX idx_reg_requests_branch_status ON public.student_registration_requests(branch_id, status);
CREATE INDEX idx_memberships_student_status ON public.memberships(student_id, status);
CREATE INDEX idx_memberships_branch_end ON public.memberships(branch_id, end_date);
CREATE INDEX idx_book_copies_branch_book_status ON public.book_copies(branch_id, book_id, availability_status);
CREATE INDEX idx_book_circulations_branch_status ON public.book_circulations(branch_id, status, due_date);
CREATE INDEX idx_book_circulations_student ON public.book_circulations(student_id, status);
CREATE INDEX idx_book_fines_branch_status ON public.book_fines(branch_id, status);
CREATE INDEX idx_seats_hall_status ON public.seats(study_hall_id, current_status);
CREATE INDEX idx_seat_allocations_branch_dates ON public.seat_allocations(branch_id, start_date, end_date, status);
CREATE INDEX idx_student_attendance_branch_date ON public.student_attendance(branch_id, attendance_date, status);
CREATE INDEX idx_invoices_branch_student ON public.invoices(branch_id, student_id, status);
CREATE INDEX idx_payments_branch_paid_at ON public.payments(branch_id, paid_at DESC);
CREATE INDEX idx_payments_student ON public.payments(student_id);
CREATE INDEX idx_transactions_branch_date ON public.transactions(branch_id, transaction_date DESC);
CREATE INDEX idx_expenses_branch_date ON public.expenses(branch_id, expense_date DESC);
CREATE INDEX idx_lockers_branch_status ON public.lockers(branch_id, status);
CREATE INDEX idx_locker_allocations_student ON public.locker_allocations(student_id, status);
CREATE INDEX idx_test_attempts_student_test ON public.test_attempts(student_id, test_id);
CREATE INDEX idx_notifications_branch_pub ON public.notifications(branch_id, published_at DESC);
CREATE INDEX idx_notif_recipients_user_unread ON public.notification_recipients(user_id, is_read);
CREATE INDEX idx_audit_logs_branch_created ON public.audit_logs(branch_id, created_at DESC);

-- ============================================================================
-- PRIVATE SECURITY HELPER FUNCTIONS (Not exposed via PostgREST Data API)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT id FROM public.users
  WHERE auth_user_id = (SELECT auth.uid())
    AND deleted_at IS NULL
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = private.current_app_user_id()
      AND r.code = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_staff_for_branch(p_branch_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.staff s ON s.user_id = ur.user_id
    JOIN public.staff_branch_assignments sba ON sba.staff_id = s.id
    WHERE ur.user_id = private.current_app_user_id()
      AND r.code = 'staff'
      AND s.deleted_at IS NULL
      AND sba.is_active = TRUE
      AND sba.branch_id = p_branch_id
      AND (sba.assigned_to IS NULL OR sba.assigned_to >= CURRENT_DATE)
  );
$$;

CREATE OR REPLACE FUNCTION private.current_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT id FROM public.students
  WHERE user_id = private.current_app_user_id()
    AND deleted_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.student_branch_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT branch_id FROM public.students
  WHERE user_id = private.current_app_user_id()
    AND deleted_at IS NULL
  LIMIT 1;
$$;

-- ============================================================================
-- ENABLE RLS ON ALL PUBLIC TABLES
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_timings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_branch_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_registration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publishers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_circulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_fines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_halls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locker_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.syllabus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.syllabus_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.previous_year_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_recipients ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES: OWNER FULL ACCESS + BRANCH-ISOLATED STAFF + STUDENT SELF-ACCESS
-- ============================================================================

-- 1) Users & RBAC
CREATE POLICY "users_owner_all" ON public.users FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "users_self_select" ON public.users FOR SELECT TO authenticated
  USING (id = private.current_app_user_id());
CREATE POLICY "users_self_update" ON public.users FOR UPDATE TO authenticated
  USING (id = private.current_app_user_id()) WITH CHECK (id = private.current_app_user_id());

CREATE POLICY "roles_read_auth" ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "roles_owner_write" ON public.roles FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "permissions_read_auth" ON public.permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "role_permissions_read_auth" ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "user_roles_owner_all" ON public.user_roles FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "user_roles_self_select" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = private.current_app_user_id());

-- 2) Branches & Config
CREATE POLICY "branches_owner_all" ON public.branches FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "branches_staff_student_select" ON public.branches FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(id) OR id = private.student_branch_id());

CREATE POLICY "branch_settings_owner_all" ON public.branch_settings FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "branch_settings_staff_select" ON public.branch_settings FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));

CREATE POLICY "branch_timings_owner_all" ON public.branch_timings FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "branch_timings_branch_select" ON public.branch_timings FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());

CREATE POLICY "holidays_owner_all" ON public.holidays FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "holidays_branch_select" ON public.holidays FOR SELECT TO authenticated
  USING (branch_id IS NULL OR private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());

CREATE POLICY "system_settings_owner_all" ON public.system_settings FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "audit_logs_owner_select" ON public.audit_logs FOR SELECT TO authenticated
  USING (private.is_owner());

-- 3) Staff
CREATE POLICY "staff_owner_all" ON public.staff FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "staff_self_select" ON public.staff FOR SELECT TO authenticated
  USING (user_id = private.current_app_user_id());

CREATE POLICY "staff_assign_owner_all" ON public.staff_branch_assignments FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "staff_assign_self_select" ON public.staff_branch_assignments FOR SELECT TO authenticated
  USING (staff_id IN (SELECT id FROM public.staff WHERE user_id = private.current_app_user_id()));

CREATE POLICY "staff_attendance_owner_all" ON public.staff_attendance FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "staff_attendance_branch_staff" ON public.staff_attendance FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));

CREATE POLICY "salaries_owner_all" ON public.salaries FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "salaries_self_select" ON public.salaries FOR SELECT TO authenticated
  USING (staff_id IN (SELECT id FROM public.staff WHERE user_id = private.current_app_user_id()));

-- 4) Students & Memberships
CREATE POLICY "batches_owner_all" ON public.batches FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "batches_branch_staff" ON public.batches FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "batches_student_select" ON public.batches FOR SELECT TO authenticated
  USING (branch_id = private.student_branch_id());

CREATE POLICY "plans_owner_all" ON public.membership_plans FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "plans_read_branch" ON public.membership_plans FOR SELECT TO authenticated
  USING (branch_id IS NULL OR private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());
CREATE POLICY "plan_features_read" ON public.membership_features FOR SELECT TO authenticated USING (true);
CREATE POLICY "plan_features_owner_all" ON public.membership_features FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "students_owner_all" ON public.students FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "students_staff_branch" ON public.students FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "students_self_select" ON public.students FOR SELECT TO authenticated
  USING (id = private.current_student_id());

CREATE POLICY "reg_req_owner_all" ON public.student_registration_requests FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "reg_req_staff_select" ON public.student_registration_requests FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));
CREATE POLICY "reg_req_student_self" ON public.student_registration_requests FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "student_docs_owner_all" ON public.student_documents FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "student_docs_staff_branch" ON public.student_documents FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "student_docs_self" ON public.student_documents FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "memberships_owner_all" ON public.memberships FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "memberships_staff_branch" ON public.memberships FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "memberships_student_self" ON public.memberships FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "membership_history_owner_all" ON public.membership_history FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "membership_history_staff_branch" ON public.membership_history FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));
CREATE POLICY "membership_history_student_self" ON public.membership_history FOR SELECT TO authenticated
  USING (membership_id IN (SELECT id FROM public.memberships WHERE student_id = private.current_student_id()));

-- 5) Books (Global Catalog + Branch Copies & Circulations)
CREATE POLICY "categories_read" ON public.categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "categories_owner_staff" ON public.categories FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "authors_read" ON public.authors FOR SELECT TO authenticated USING (true);
CREATE POLICY "authors_owner_all" ON public.authors FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "publishers_read" ON public.publishers FOR SELECT TO authenticated USING (true);
CREATE POLICY "publishers_owner_all" ON public.publishers FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "books_read" ON public.books FOR SELECT TO authenticated USING (true);
CREATE POLICY "books_owner_all" ON public.books FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "book_copies_owner_all" ON public.book_copies FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_copies_staff_branch" ON public.book_copies FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "book_copies_student_branch" ON public.book_copies FOR SELECT TO authenticated
  USING (branch_id = private.student_branch_id());

CREATE POLICY "book_purchases_owner_all" ON public.book_purchases FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_purchases_staff_branch" ON public.book_purchases FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));

CREATE POLICY "book_circulations_owner_all" ON public.book_circulations FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_circulations_staff_branch" ON public.book_circulations FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "book_circulations_student_self" ON public.book_circulations FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "book_sales_owner_all" ON public.book_sales FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_sales_staff_branch" ON public.book_sales FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "book_sales_student_self" ON public.book_sales FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "book_res_owner_all" ON public.book_reservations FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_res_staff_branch" ON public.book_reservations FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "book_res_student_self" ON public.book_reservations FOR ALL TO authenticated
  USING (student_id = private.current_student_id()) WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "book_fines_owner_all" ON public.book_fines FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "book_fines_staff_branch" ON public.book_fines FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "book_fines_student_self" ON public.book_fines FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

-- 6) Study Halls, Seats, Attendance
CREATE POLICY "floors_owner_all" ON public.floors FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "floors_branch_read" ON public.floors FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());

CREATE POLICY "study_halls_owner_all" ON public.study_halls FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "study_halls_staff_branch" ON public.study_halls FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "study_halls_student_read" ON public.study_halls FOR SELECT TO authenticated
  USING (branch_id = private.student_branch_id());

CREATE POLICY "seats_owner_all" ON public.seats FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "seats_staff_branch" ON public.seats FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "seats_student_read" ON public.seats FOR SELECT TO authenticated
  USING (branch_id = private.student_branch_id());

CREATE POLICY "seat_alloc_owner_all" ON public.seat_allocations FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "seat_alloc_staff_branch" ON public.seat_allocations FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "seat_alloc_student_self" ON public.seat_allocations FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "seat_change_owner_all" ON public.seat_change_requests FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "seat_change_staff_branch" ON public.seat_change_requests FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "seat_change_student_self" ON public.seat_change_requests FOR ALL TO authenticated
  USING (student_id = private.current_student_id()) WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "attendance_owner_all" ON public.student_attendance FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "attendance_staff_branch" ON public.student_attendance FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "attendance_student_self" ON public.student_attendance FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

-- 7) Finance & Lockers
CREATE POLICY "payment_methods_read" ON public.payment_methods FOR SELECT TO authenticated USING (true);
CREATE POLICY "payment_methods_owner_all" ON public.payment_methods FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "invoices_owner_all" ON public.invoices FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "invoices_staff_branch" ON public.invoices FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "invoices_student_self" ON public.invoices FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "payments_owner_all" ON public.payments FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "payments_staff_branch" ON public.payments FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "payments_student_self" ON public.payments FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "refunds_owner_all" ON public.refunds FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "refunds_staff_branch" ON public.refunds FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));
CREATE POLICY "refunds_student_self" ON public.refunds FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "expenses_owner_all" ON public.expenses FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "expenses_staff_branch" ON public.expenses FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));

CREATE POLICY "transactions_owner_all" ON public.transactions FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "transactions_staff_branch" ON public.transactions FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));

CREATE POLICY "lockers_owner_all" ON public.lockers FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "lockers_staff_branch" ON public.lockers FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "lockers_student_read" ON public.lockers FOR SELECT TO authenticated
  USING (branch_id = private.student_branch_id());

CREATE POLICY "locker_alloc_owner_all" ON public.locker_allocations FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "locker_alloc_staff_branch" ON public.locker_allocations FOR ALL TO authenticated
  USING (private.is_staff_for_branch(branch_id)) WITH CHECK (private.is_staff_for_branch(branch_id));
CREATE POLICY "locker_alloc_student_self" ON public.locker_allocations FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

-- 8) MPSC Study Material & Mock Tests
CREATE POLICY "subjects_read" ON public.subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY "subjects_owner_all" ON public.subjects FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "syllabus_read" ON public.syllabus FOR SELECT TO authenticated USING (true);
CREATE POLICY "syllabus_owner_all" ON public.syllabus FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "syllabus_topics_read" ON public.syllabus_topics FOR SELECT TO authenticated USING (true);
CREATE POLICY "syllabus_topics_owner_all" ON public.syllabus_topics FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "pyp_read" ON public.previous_year_papers FOR SELECT TO authenticated USING (true);
CREATE POLICY "pyp_owner_all" ON public.previous_year_papers FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "study_materials_owner_all" ON public.study_materials FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "study_materials_branch_read" ON public.study_materials FOR SELECT TO authenticated
  USING (branch_id IS NULL OR private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());

CREATE POLICY "tests_owner_all" ON public.tests FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "tests_branch_read" ON public.tests FOR SELECT TO authenticated
  USING (
    is_published = TRUE AND (branch_id IS NULL OR private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id())
  );

CREATE POLICY "questions_read_published" ON public.questions FOR SELECT TO authenticated
  USING (test_id IN (SELECT id FROM public.tests WHERE is_published = TRUE) OR private.is_owner());
CREATE POLICY "questions_owner_all" ON public.questions FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "options_read_published" ON public.options FOR SELECT TO authenticated
  USING (question_id IN (SELECT q.id FROM public.questions q JOIN public.tests t ON t.id = q.test_id WHERE t.is_published = TRUE) OR private.is_owner());
CREATE POLICY "options_owner_all" ON public.options FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "test_attempts_owner_all" ON public.test_attempts FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "test_attempts_staff_branch" ON public.test_attempts FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));
CREATE POLICY "test_attempts_student_self" ON public.test_attempts FOR ALL TO authenticated
  USING (student_id = private.current_student_id()) WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "student_answers_owner_all" ON public.student_answers FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "student_answers_student_self" ON public.student_answers FOR ALL TO authenticated
  USING (attempt_id IN (SELECT id FROM public.test_attempts WHERE student_id = private.current_student_id()))
  WITH CHECK (attempt_id IN (SELECT id FROM public.test_attempts WHERE student_id = private.current_student_id()));

-- 9) Notifications
CREATE POLICY "notifications_owner_all" ON public.notifications FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "notifications_branch_read" ON public.notifications FOR SELECT TO authenticated
  USING (branch_id IS NULL OR private.is_staff_for_branch(branch_id) OR branch_id = private.student_branch_id());

CREATE POLICY "notif_recipients_owner_all" ON public.notification_recipients FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());
CREATE POLICY "notif_recipients_self" ON public.notification_recipients FOR ALL TO authenticated
  USING (user_id = private.current_app_user_id()) WITH CHECK (user_id = private.current_app_user_id());
