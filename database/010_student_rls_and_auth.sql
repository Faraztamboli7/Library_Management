-- ============================================================================
-- 010_student_rls_and_auth.sql
-- Student Self-Service RLS Policies & Student Auth Account (Aarav Joshi)
-- ============================================================================

-- Allow students to update permitted profile fields (address) on their own record
CREATE POLICY "students_self_update" ON public.students FOR UPDATE TO authenticated
  USING (id = private.current_student_id())
  WITH CHECK (id = private.current_student_id());

-- Allow students to book and cancel their own seat allocations
CREATE POLICY "seat_alloc_student_insert" ON public.seat_allocations FOR INSERT TO authenticated
  WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "seat_alloc_student_update" ON public.seat_allocations FOR UPDATE TO authenticated
  USING (student_id = private.current_student_id())
  WITH CHECK (student_id = private.current_student_id());

-- Allow students to check in and check out
CREATE POLICY "attendance_student_insert" ON public.student_attendance FOR INSERT TO authenticated
  WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "attendance_student_update" ON public.student_attendance FOR UPDATE TO authenticated
  USING (student_id = private.current_student_id())
  WITH CHECK (student_id = private.current_student_id());

-- Allow students to pay fees/fines and record their own transactions
CREATE POLICY "payments_student_insert" ON public.payments FOR INSERT TO authenticated
  WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "transactions_student_insert" ON public.transactions FOR INSERT TO authenticated
  WITH CHECK (branch_id = private.student_branch_id());

CREATE POLICY "book_fines_student_update" ON public.book_fines FOR UPDATE TO authenticated
  USING (student_id = private.current_student_id())
  WITH CHECK (student_id = private.current_student_id());

-- Allow students to purchase/renew memberships
CREATE POLICY "memberships_student_insert" ON public.memberships FOR INSERT TO authenticated
  WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "memberships_student_update" ON public.memberships FOR UPDATE TO authenticated
  USING (student_id = private.current_student_id())
  WITH CHECK (student_id = private.current_student_id());

CREATE POLICY "membership_history_student_insert" ON public.membership_history FOR INSERT TO authenticated
  WITH CHECK (membership_id IN (SELECT id FROM public.memberships WHERE student_id = private.current_student_id()));

-- Allow students to request locker allocations
CREATE POLICY "locker_alloc_student_insert" ON public.locker_allocations FOR INSERT TO authenticated
  WITH CHECK (student_id = private.current_student_id());

-- Allow students to submit feedback/support messages via notifications
CREATE POLICY "notifications_student_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (sender_id = private.current_app_user_id());

-- Create & Link Student Auth User (aarav.joshi@student.in / Student@123456)
DO $$
DECLARE
  v_stu_uid UUID := 'cccccccc-0000-0000-0000-000000000003';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'aarav.joshi@student.in') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_stu_uid, 'authenticated', 'authenticated',
      'aarav.joshi@student.in',
      crypt('Student@123456', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"],"role":"student"}'::jsonb,
      '{"full_name":"Aarav Joshi"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_stu_uid,
      jsonb_build_object('sub', v_stu_uid::text, 'email', 'aarav.joshi@student.in'),
      'email', v_stu_uid::text, now(), now(), now()
    );
  END IF;

  UPDATE public.users
  SET auth_user_id = (SELECT id FROM auth.users WHERE email = 'aarav.joshi@student.in' LIMIT 1)
  WHERE email = 'aarav.joshi@student.in';
END $$;
