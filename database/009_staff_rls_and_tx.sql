-- ============================================================================
-- 009_staff_rls_and_tx.sql
-- Additional Staff RLS Policies, Atomic Book Issue/Return RPCs, & Staff Auth
-- ============================================================================

-- Staff RLS permissions for daily branch operations
CREATE POLICY "reg_req_staff_insert" ON public.student_registration_requests FOR INSERT TO authenticated
  WITH CHECK (private.is_staff_for_branch(branch_id));

CREATE POLICY "books_staff_write" ON public.books FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL))
  WITH CHECK (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL));

CREATE POLICY "categories_staff_write" ON public.categories FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL))
  WITH CHECK (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL));

CREATE POLICY "authors_staff_write" ON public.authors FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL))
  WITH CHECK (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL));

CREATE POLICY "publishers_staff_write" ON public.publishers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL))
  WITH CHECK (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL));

CREATE POLICY "membership_history_staff_insert" ON public.membership_history FOR INSERT TO authenticated
  WITH CHECK (private.is_staff_for_branch(branch_id));

CREATE POLICY "transactions_staff_insert" ON public.transactions FOR INSERT TO authenticated
  WITH CHECK (private.is_staff_for_branch(branch_id));

CREATE POLICY "notifications_staff_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (branch_id IS NOT NULL AND private.is_staff_for_branch(branch_id));

CREATE POLICY "notif_recipients_staff_insert" ON public.notification_recipients FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.staff WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL));

CREATE POLICY "audit_logs_auth_insert" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "staff_att_self_write" ON public.staff_attendance FOR ALL TO authenticated
  USING (staff_id IN (SELECT id FROM public.staff WHERE user_id = private.current_app_user_id()))
  WITH CHECK (staff_id IN (SELECT id FROM public.staff WHERE user_id = private.current_app_user_id()));

CREATE POLICY "refunds_staff_insert" ON public.refunds FOR INSERT TO authenticated
  WITH CHECK (private.is_staff_for_branch(branch_id));

-- Atomic Book Issue Transaction
CREATE OR REPLACE FUNCTION public.issue_book_tx(
  p_branch_id UUID,
  p_book_copy_id UUID,
  p_student_id UUID,
  p_due_date DATE,
  p_circulation_type VARCHAR DEFAULT 'issue',
  p_rental_fee NUMERIC DEFAULT 0
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_copy_status VARCHAR;
  v_has_membership BOOLEAN;
  v_circ_id UUID;
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;

  SELECT EXISTS (
    SELECT 1 FROM public.memberships
    WHERE student_id = p_student_id AND branch_id = p_branch_id AND status = 'active' AND end_date >= CURRENT_DATE
  ) INTO v_has_membership;

  IF NOT v_has_membership THEN
    RAISE EXCEPTION 'Student does not have an active membership in this branch.';
  END IF;

  SELECT availability_status INTO v_copy_status
  FROM public.book_copies
  WHERE id = p_book_copy_id AND branch_id = p_branch_id
  FOR UPDATE;

  IF v_copy_status IS NULL OR v_copy_status <> 'available' THEN
    RAISE EXCEPTION 'Book copy is not available (current status: %).', COALESCE(v_copy_status, 'not found');
  END IF;

  INSERT INTO public.book_circulations (
    branch_id, book_copy_id, student_id, circulation_type, due_date, rental_fee, status, issued_by
  ) VALUES (
    p_branch_id, p_book_copy_id, p_student_id, p_circulation_type, p_due_date, COALESCE(p_rental_fee, 0), 'issued', v_user_id
  ) RETURNING id INTO v_circ_id;

  UPDATE public.book_copies
  SET availability_status = CASE WHEN p_circulation_type = 'rental' THEN 'rented' ELSE 'issued' END
  WHERE id = p_book_copy_id;

  RETURN v_circ_id;
END;
$$;

-- Atomic Book Return Transaction with Automatic Fine Calculation
CREATE OR REPLACE FUNCTION public.return_book_tx(
  p_circulation_id UUID,
  p_condition VARCHAR DEFAULT 'good'
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_circ RECORD;
  v_daily_fine NUMERIC := 10.00;
  v_days_late INTEGER := 0;
  v_fine_amount NUMERIC := 0;
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;

  SELECT * INTO v_circ FROM public.book_circulations WHERE id = p_circulation_id FOR UPDATE;
  IF v_circ IS NULL OR v_circ.status = 'returned' THEN
    RAISE EXCEPTION 'Circulation record not found or already returned.';
  END IF;

  SELECT COALESCE(daily_fine_amount, 10.00) INTO v_daily_fine
  FROM public.branch_settings WHERE branch_id = v_circ.branch_id;

  v_days_late := GREATEST(0, CURRENT_DATE - v_circ.due_date);
  v_fine_amount := v_days_late * v_daily_fine;

  UPDATE public.book_circulations
  SET returned_at = now(), status = 'returned', returned_to = v_user_id
  WHERE id = p_circulation_id;

  UPDATE public.book_copies
  SET availability_status = CASE WHEN p_condition IN ('damaged', 'lost') THEN 'maintenance' ELSE 'available' END,
      condition = p_condition
  WHERE id = v_circ.book_copy_id;

  IF v_fine_amount > 0 THEN
    INSERT INTO public.book_fines (branch_id, circulation_id, student_id, fine_reason, amount, status)
    VALUES (v_circ.branch_id, p_circulation_id, v_circ.student_id, 'overdue', v_fine_amount, 'unpaid');
  END IF;

  RETURN v_fine_amount;
END;
$$;

-- Link Pune Librarian Auth User (sneha.pune@sahyadrilibrary.in / Staff@123456)
DO $$
DECLARE
  v_staff_uid UUID := 'bbbbbbbb-0000-0000-0000-000000000002';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'sneha.pune@sahyadrilibrary.in') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_staff_uid, 'authenticated', 'authenticated',
      'sneha.pune@sahyadrilibrary.in',
      crypt('Staff@123456', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"],"role":"staff"}'::jsonb,
      '{"full_name":"Sneha Kulkarni"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_staff_uid,
      jsonb_build_object('sub', v_staff_uid::text, 'email', 'sneha.pune@sahyadrilibrary.in'),
      'email', v_staff_uid::text, now(), now(), now()
    );
  END IF;

  UPDATE public.users
  SET auth_user_id = (SELECT id FROM auth.users WHERE email = 'sneha.pune@sahyadrilibrary.in' LIMIT 1)
  WHERE email = 'sneha.pune@sahyadrilibrary.in';
END $$;
