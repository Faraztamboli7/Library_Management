-- Register staff-entered students atomically and recover pending self-registrations.

CREATE OR REPLACE FUNCTION public.register_student_by_staff(
  p_branch_id UUID,
  p_full_name TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_age SMALLINT,
  p_enrollment_no TEXT,
  p_batch_id UUID,
  p_target_exam TEXT,
  p_gender TEXT,
  p_address TEXT,
  p_guardian_name TEXT,
  p_guardian_phone TEXT,
  p_requested_plan_id UUID,
  p_doc_type TEXT,
  p_doc_url TEXT,
  p_avatar_url TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_student_id UUID;
  v_role_id SMALLINT;
  v_email TEXT := LOWER(BTRIM(p_email));
  v_phone TEXT := BTRIM(p_phone);
  v_full_name TEXT := BTRIM(p_full_name);
  v_enrollment_no TEXT := UPPER(BTRIM(p_enrollment_no));
  v_matching_user_ids UUID[];
  v_existing_user RECORD;
  v_existing_student RECORD;
  v_constraint_name TEXT;
BEGIN
  IF NOT private.is_staff_for_branch(p_branch_id) THEN
    RAISE EXCEPTION 'You are not authorized to register students for this branch.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.branches
    WHERE id = p_branch_id AND is_active = TRUE AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'This branch is inactive or unavailable.';
  END IF;

  IF v_full_name IS NULL OR LENGTH(v_full_name) < 2 OR LENGTH(v_full_name) > 150 THEN
    RAISE EXCEPTION 'Enter a student name between 2 and 150 characters.';
  END IF;
  IF v_email IS NULL OR v_email = '' OR LENGTH(v_email) > 255 OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address.';
  END IF;
  IF v_phone IS NULL OR v_phone !~ '^[+]?[0-9 ()-]{7,20}$'
     OR LENGTH(REGEXP_REPLACE(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
    RAISE EXCEPTION 'Enter a valid mobile number with 7 to 15 digits.';
  END IF;
  IF p_age IS NULL OR p_age NOT BETWEEN 3 AND 120 THEN
    RAISE EXCEPTION 'Enter an age between 3 and 120.';
  END IF;
  IF v_enrollment_no IS NULL OR v_enrollment_no = '' OR LENGTH(v_enrollment_no) > 40 THEN
    RAISE EXCEPTION 'Enter a valid enrollment ID (up to 40 characters).';
  END IF;
  IF p_gender IS NULL OR p_gender NOT IN ('male', 'female', 'other') THEN
    RAISE EXCEPTION 'Choose a valid gender.';
  END IF;
  IF BTRIM(COALESCE(p_target_exam, '')) = '' OR LENGTH(BTRIM(p_target_exam)) > 100 THEN
    RAISE EXCEPTION 'Enter an exam category (up to 100 characters).';
  END IF;

  IF p_batch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.batches
    WHERE id = p_batch_id AND branch_id = p_branch_id AND is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'The selected batch is no longer available for this branch.';
  END IF;

  IF p_requested_plan_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.membership_plans
    WHERE id = p_requested_plan_id
      AND (branch_id IS NULL OR branch_id = p_branch_id)
      AND is_active = TRUE
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'The selected membership plan is no longer available.';
  END IF;

  IF NULLIF(BTRIM(COALESCE(p_doc_url, '')), '') IS NOT NULL
     AND (p_doc_type IS NULL OR p_doc_type NOT IN ('aadhaar', 'photo', 'id_card', 'marksheet', 'other')) THEN
    RAISE EXCEPTION 'Choose a valid document type.';
  END IF;

  SELECT ARRAY_AGG(DISTINCT app_user.id)
  INTO v_matching_user_ids
  FROM public.users app_user
  WHERE LOWER(app_user.email) = v_email OR app_user.phone = v_phone;

  IF COALESCE(CARDINALITY(v_matching_user_ids), 0) > 1 THEN
    RAISE EXCEPTION 'That email and mobile number belong to different existing accounts. Check the student records before continuing.';
  END IF;

  IF COALESCE(CARDINALITY(v_matching_user_ids), 0) = 1 THEN
    SELECT app_user.id, app_user.auth_user_id
    INTO v_existing_user
    FROM public.users app_user
    WHERE app_user.id = v_matching_user_ids[1]
    FOR UPDATE;

    SELECT student.id, student.branch_id, student.status
    INTO v_existing_student
    FROM public.students student
    WHERE student.user_id = v_existing_user.id
      AND student.deleted_at IS NULL
    LIMIT 1;

    IF FOUND THEN
      IF v_existing_student.branch_id <> p_branch_id THEN
        RAISE EXCEPTION 'This student is already registered at another branch. Contact the Owner to resolve the existing account.';
      END IF;
      IF v_existing_student.status <> 'pending' THEN
        RAISE EXCEPTION 'This student already has a % record. Find and update the existing student instead of registering again.', v_existing_student.status;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.student_registration_requests
        WHERE student_id = v_existing_student.id AND status = 'pending'
      ) THEN
        IF EXISTS (
          SELECT 1 FROM public.student_registration_requests
          WHERE student_id = v_existing_student.id
        ) THEN
          RAISE EXCEPTION 'This student already has a reviewed registration request. Contact the Owner before submitting another.';
        END IF;

        INSERT INTO public.student_registration_requests (student_id, branch_id, requested_plan_id, status)
        VALUES (v_existing_student.id, p_branch_id, p_requested_plan_id, 'pending');
      END IF;

      RETURN jsonb_build_object('student_id', v_existing_student.id, 'already_exists', TRUE);
    END IF;

    IF v_existing_user.auth_user_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.staff WHERE user_id = v_existing_user.id)
       OR EXISTS (
         SELECT 1
         FROM public.user_roles ur
         JOIN public.roles role ON role.id = ur.role_id
         WHERE ur.user_id = v_existing_user.id
           AND role.code <> 'student'
       ) THEN
      RAISE EXCEPTION 'That email or mobile number belongs to an existing account. Use a unique email and mobile number.';
    END IF;

    v_user_id := v_existing_user.id;
    UPDATE public.users
    SET full_name = v_full_name,
        email = v_email,
        phone = v_phone,
        avatar_url = COALESCE(NULLIF(p_avatar_url, ''), avatar_url)
    WHERE id = v_user_id;
  ELSE
    INSERT INTO public.users (full_name, email, phone, avatar_url)
    VALUES (v_full_name, v_email, v_phone, NULLIF(p_avatar_url, ''))
    RETURNING id INTO v_user_id;
  END IF;

  SELECT role.id INTO v_role_id
  FROM public.roles role
  WHERE role.code = 'student';
  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Student role is not configured in the database.';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id)
  VALUES (v_user_id, v_role_id)
  ON CONFLICT (user_id, role_id) DO NOTHING;

  INSERT INTO public.students (
    user_id, branch_id, batch_id, age, enrollment_no, gender, address,
    guardian_name, guardian_phone, target_exam, status
  )
  VALUES (
    v_user_id, p_branch_id, p_batch_id, p_age, v_enrollment_no, p_gender,
    NULLIF(BTRIM(COALESCE(p_address, '')), ''),
    NULLIF(BTRIM(COALESCE(p_guardian_name, '')), ''),
    NULLIF(BTRIM(COALESCE(p_guardian_phone, '')), ''),
    BTRIM(p_target_exam), 'pending'
  )
  RETURNING id INTO v_student_id;

  IF NULLIF(BTRIM(COALESCE(p_doc_url, '')), '') IS NOT NULL THEN
    INSERT INTO public.student_documents (student_id, branch_id, document_type, file_url)
    VALUES (v_student_id, p_branch_id, p_doc_type, BTRIM(p_doc_url));
  END IF;

  INSERT INTO public.student_registration_requests (student_id, branch_id, requested_plan_id, status)
  VALUES (v_student_id, p_branch_id, p_requested_plan_id, 'pending');

  RETURN jsonb_build_object('student_id', v_student_id, 'already_exists', FALSE);
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_constraint_name = CONSTRAINT_NAME;
    CASE v_constraint_name
      WHEN 'users_email_key' THEN
        RAISE EXCEPTION 'This email is already registered. Search existing student records or use the existing online registration request.';
      WHEN 'users_phone_key' THEN
        RAISE EXCEPTION 'This mobile number is already registered. Check the existing student record or enter a different number.';
      WHEN 'students_enrollment_no_key' THEN
        RAISE EXCEPTION 'This enrollment ID is already in use. Generate a different enrollment ID.';
      ELSE
        RAISE EXCEPTION 'A duplicate value conflicts with an existing record. Check the email, mobile number, and enrollment ID.';
    END CASE;
END;
$$;

REVOKE ALL ON FUNCTION public.register_student_by_staff(
  UUID, TEXT, TEXT, TEXT, SMALLINT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  UUID, TEXT, TEXT, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_student_by_staff(
  UUID, TEXT, TEXT, TEXT, SMALLINT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  UUID, TEXT, TEXT, TEXT
) TO authenticated;

NOTIFY pgrst, 'reload schema';
