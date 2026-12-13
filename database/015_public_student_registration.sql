-- Secure self-service registration and owner-only review actions.

CREATE OR REPLACE FUNCTION public.create_pending_student_from_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_student_id UUID;
  v_role_id SMALLINT;
  v_enrollment_no VARCHAR(40);
  v_full_name TEXT;
  v_phone TEXT;
  v_branch_id UUID;
BEGIN
  IF NEW.raw_user_meta_data ->> 'registration_type' <> 'student' THEN
    RETURN NEW;
  END IF;

  v_full_name := BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''));
  v_phone := BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'phone', ''));
  IF LENGTH(v_full_name) < 2 OR LENGTH(v_full_name) > 150 OR NEW.email IS NULL THEN
    RAISE EXCEPTION 'Enter a valid name and email address.';
  END IF;
  IF v_phone !~ '^[+]?[0-9 ()-]{7,20}$'
     OR LENGTH(REGEXP_REPLACE(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
    RAISE EXCEPTION 'Enter a valid phone number.';
  END IF;

  BEGIN
    v_branch_id := NULLIF(NEW.raw_user_meta_data ->> 'branch_id', '')::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'Select an active library branch.';
  END;

  IF NOT EXISTS (
    SELECT 1
    FROM public.branches b
    WHERE b.id = v_branch_id
      AND b.is_active = TRUE
      AND b.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Selected branch is unavailable.';
  END IF;

  SELECT r.id INTO v_role_id
  FROM public.roles r
  WHERE r.code = 'student';

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Student role is not configured.';
  END IF;

  INSERT INTO public.users (auth_user_id, full_name, email, phone)
  VALUES (NEW.id, v_full_name, LOWER(NEW.email), v_phone)
  RETURNING id INTO v_user_id;

  INSERT INTO public.user_roles (user_id, role_id)
  VALUES (v_user_id, v_role_id);

  v_enrollment_no := 'STU-' || TO_CHAR(CURRENT_DATE, 'YYYY') || '-' ||
    UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 12));

  INSERT INTO public.students (user_id, branch_id, enrollment_no, status)
  VALUES (v_user_id, v_branch_id, v_enrollment_no, 'pending')
  RETURNING id INTO v_student_id;

  INSERT INTO public.student_registration_requests (student_id, branch_id, status)
  VALUES (v_student_id, v_branch_id, 'pending');

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.create_pending_student_from_auth_user()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_create_pending_student ON auth.users;
CREATE TRIGGER on_auth_user_create_pending_student
  AFTER INSERT ON auth.users
  FOR EACH ROW
  WHEN (NEW.raw_user_meta_data ->> 'registration_type' = 'student')
  EXECUTE FUNCTION public.create_pending_student_from_auth_user();

CREATE OR REPLACE FUNCTION public.review_student_registration(
  p_request_id UUID,
  p_status TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_student_id UUID;
  v_student_user_id UUID;
  v_branch_id UUID;
  v_enrollment_no VARCHAR(40);
  v_reviewer_id UUID;
  v_notification_id UUID;
  v_reason TEXT;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid registration decision.';
  END IF;

  SELECT u.id INTO v_reviewer_id
  FROM public.users u
  JOIN public.user_roles ur ON ur.user_id = u.id
  JOIN public.roles r ON r.id = ur.role_id
  WHERE u.auth_user_id = auth.uid()
    AND r.code = 'owner'
    AND u.is_active = TRUE
    AND u.deleted_at IS NULL
  LIMIT 1;

  IF v_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Only an active Owner can review student registrations.';
  END IF;

  SELECT reg_request.student_id, reg_request.branch_id, student.user_id, student.enrollment_no
  INTO v_student_id, v_branch_id, v_student_user_id, v_enrollment_no
  FROM public.student_registration_requests reg_request
  JOIN public.students student ON student.id = reg_request.student_id
  WHERE reg_request.id = p_request_id
    AND reg_request.status = 'pending'
  FOR UPDATE OF reg_request;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Pending registration request not found.';
  END IF;

  v_reason := COALESCE(NULLIF(BTRIM(p_rejection_reason), ''), 'Contact the library for assistance.');

  UPDATE public.students
  SET status = p_status
  WHERE id = v_student_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student is no longer pending approval.';
  END IF;

  UPDATE public.student_registration_requests
  SET status = p_status,
      reviewed_by = v_reviewer_id,
      reviewed_at = now(),
      rejection_reason = CASE
        WHEN p_status = 'rejected' THEN NULLIF(BTRIM(p_rejection_reason), '')
        ELSE NULL
      END
  WHERE id = p_request_id;

  INSERT INTO public.notifications (
    branch_id, title, message, notification_type, target_role_code, sender_id
  )
  VALUES (
    v_branch_id,
    CASE WHEN p_status = 'approved' THEN 'Registration Approved!' ELSE 'Registration Rejected' END,
    CASE
      WHEN p_status = 'approved' THEN
        'Welcome! Your student registration (' || v_enrollment_no || ') has been approved by the Owner.'
      ELSE
        'Your registration request was declined. Reason: ' || v_reason
    END,
    'system',
    'student',
    v_reviewer_id
  )
  RETURNING id INTO v_notification_id;

  INSERT INTO public.notification_recipients (notification_id, user_id)
  VALUES (v_notification_id, v_student_user_id);

  INSERT INTO public.audit_logs (
    branch_id, user_id, action, table_name, record_id, new_values
  )
  VALUES (
    v_branch_id,
    v_reviewer_id,
    CASE WHEN p_status = 'approved' THEN 'APPROVE' ELSE 'REJECT' END,
    'student_registration_requests',
    p_request_id,
    jsonb_build_object('student_id', v_student_id, 'status', p_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_student_registration(UUID, TEXT, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_student_registration(UUID, TEXT, TEXT)
  TO authenticated;
