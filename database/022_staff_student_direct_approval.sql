-- Staff-created students are approved directly. Public self-registrations remain pending.

DO $$
BEGIN
  IF to_regprocedure('public.register_student_by_staff_pending(uuid,text,text,text,smallint,text,uuid,text,text,text,text,text,uuid,text,text,text)') IS NULL THEN
    ALTER FUNCTION public.register_student_by_staff(
      UUID, TEXT, TEXT, TEXT, SMALLINT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
      UUID, TEXT, TEXT, TEXT
    ) RENAME TO register_student_by_staff_pending;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.register_student_by_staff_pending(
  UUID, TEXT, TEXT, TEXT, SMALLINT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  UUID, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated;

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
  v_result JSONB;
  v_student_id UUID;
  v_staff_user_id UUID;
BEGIN
  v_result := public.register_student_by_staff_pending(
    p_branch_id,
    p_full_name,
    p_email,
    p_phone,
    p_age,
    p_enrollment_no,
    p_batch_id,
    p_target_exam,
    p_gender,
    p_address,
    p_guardian_name,
    p_guardian_phone,
    p_requested_plan_id,
    p_doc_type,
    p_doc_url,
    p_avatar_url
  );

  IF COALESCE((v_result ->> 'already_exists')::BOOLEAN, FALSE) THEN
    RETURN v_result;
  END IF;

  v_student_id := (v_result ->> 'student_id')::UUID;
  v_staff_user_id := private.current_app_user_id();

  UPDATE public.students
  SET status = 'approved'
  WHERE id = v_student_id
    AND branch_id = p_branch_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff-created student could not be approved.';
  END IF;

  UPDATE public.student_registration_requests
  SET status = 'approved',
      reviewed_by = v_staff_user_id,
      reviewed_at = now()
  WHERE student_id = v_student_id
    AND branch_id = p_branch_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff-created student registration request could not be finalized.';
  END IF;

  RETURN v_result;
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

-- Finalize existing staff-created pending records; self-registrations have linked Auth users.
UPDATE public.students AS student
SET status = 'approved'
FROM public.users AS app_user
WHERE app_user.id = student.user_id
  AND app_user.auth_user_id IS NULL
  AND student.status = 'pending'
  AND student.deleted_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.student_registration_requests AS registration
    WHERE registration.student_id = student.id
      AND registration.status = 'pending'
  );

UPDATE public.student_registration_requests AS registration
SET status = 'approved',
    reviewed_at = COALESCE(registration.reviewed_at, now())
FROM public.students AS student
JOIN public.users AS app_user ON app_user.id = student.user_id
WHERE registration.student_id = student.id
  AND app_user.auth_user_id IS NULL
  AND student.status = 'approved'
  AND registration.status = 'pending';

NOTIFY pgrst, 'reload schema';
