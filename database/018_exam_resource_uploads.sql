ALTER TABLE public.syllabus
  ADD COLUMN IF NOT EXISTS syllabus_url TEXT;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS topic_id UUID REFERENCES public.syllabus_topics(id) ON DELETE SET NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-resources',
  'learning-resources',
  TRUE,
  20971520,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "learning_resources_owner_insert" ON storage.objects;
CREATE POLICY "learning_resources_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'learning-resources' AND private.is_owner());

DROP POLICY IF EXISTS "learning_resources_owner_update" ON storage.objects;
CREATE POLICY "learning_resources_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'learning-resources' AND private.is_owner())
  WITH CHECK (bucket_id = 'learning-resources' AND private.is_owner());

DROP POLICY IF EXISTS "learning_resources_owner_delete" ON storage.objects;
CREATE POLICY "learning_resources_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'learning-resources' AND private.is_owner());

DROP POLICY IF EXISTS "tests_branch_read" ON public.tests;
CREATE POLICY "tests_branch_read" ON public.tests
  FOR SELECT TO authenticated
  USING (
    is_published = TRUE
    AND deleted_at IS NULL
    AND (scheduled_at IS NULL OR scheduled_at <= now())
    AND (
      (branch_id IS NOT NULL AND private.is_staff_for_branch(branch_id))
      OR EXISTS (
        SELECT 1
        FROM public.students s
        WHERE s.id = private.current_student_id()
          AND s.status = 'approved'
          AND s.deleted_at IS NULL
          AND (branch_id IS NULL OR branch_id = s.branch_id)
      )
    )
  );

DROP POLICY IF EXISTS "questions_read_published" ON public.questions;
DROP POLICY IF EXISTS "options_read_published" ON public.options;

DROP POLICY IF EXISTS "test_attempts_student_self" ON public.test_attempts;
DROP POLICY IF EXISTS "test_attempts_student_read" ON public.test_attempts;
CREATE POLICY "test_attempts_student_read" ON public.test_attempts
  FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

DROP POLICY IF EXISTS "student_answers_student_self" ON public.student_answers;
DROP POLICY IF EXISTS "student_answers_student_read" ON public.student_answers;
CREATE POLICY "student_answers_student_read" ON public.student_answers
  FOR SELECT TO authenticated
  USING (attempt_id IN (
    SELECT id FROM public.test_attempts
    WHERE student_id = private.current_student_id()
  ));

CREATE OR REPLACE FUNCTION public.get_available_test_questions(p_test_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_student_id UUID := private.current_student_id();
  v_student_branch UUID;
  v_test public.tests%ROWTYPE;
  v_questions JSONB;
BEGIN
  SELECT branch_id INTO v_student_branch
  FROM public.students
  WHERE id = v_student_id AND status = 'approved' AND deleted_at IS NULL;

  IF v_student_id IS NULL OR v_student_branch IS NULL THEN
    RAISE EXCEPTION 'An approved student account is required.';
  END IF;

  SELECT * INTO v_test
  FROM public.tests
  WHERE id = p_test_id
    AND is_published = TRUE
    AND deleted_at IS NULL
    AND (scheduled_at IS NULL OR scheduled_at <= now());

  IF NOT FOUND OR (v_test.branch_id IS NOT NULL AND v_test.branch_id <> v_student_branch) THEN
    RAISE EXCEPTION 'This test is not currently available for your branch.';
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'question_text', q.question_text,
      'question_type', q.question_type,
      'marks', q.marks,
      'negative_marks', q.negative_marks,
      'topic_id', q.topic_id,
      'options', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', o.id,
          'option_label', o.option_label,
          'option_text', o.option_text
        ) ORDER BY o.option_label)
        FROM public.options o
        WHERE o.question_id = q.id
      ), '[]'::JSONB)
    ) ORDER BY q.display_order, q.id
  )
  INTO v_questions
  FROM public.questions q
  WHERE q.test_id = p_test_id;

  IF COALESCE(jsonb_array_length(v_questions), 0) = 0 THEN
    RAISE EXCEPTION 'This test has no questions yet.';
  END IF;

  RETURN v_questions;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_mock_test(p_test_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_student_id UUID := private.current_student_id();
  v_branch_id UUID;
  v_attempt_id UUID;
BEGIN
  SELECT branch_id INTO v_branch_id
  FROM public.students
  WHERE id = v_student_id AND status = 'approved' AND deleted_at IS NULL;

  IF v_student_id IS NULL OR v_branch_id IS NULL THEN
    RAISE EXCEPTION 'An approved student account is required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = p_test_id
      AND t.is_published = TRUE
      AND t.deleted_at IS NULL
      AND (t.scheduled_at IS NULL OR t.scheduled_at <= now())
      AND (t.branch_id IS NULL OR t.branch_id = v_branch_id)
  ) THEN
    RAISE EXCEPTION 'This test is not currently available for your branch.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.questions WHERE test_id = p_test_id) THEN
    RAISE EXCEPTION 'This test has no questions yet.';
  END IF;

  INSERT INTO public.test_attempts (test_id, student_id, branch_id, status)
  VALUES (p_test_id, v_student_id, v_branch_id, 'in_progress')
  RETURNING id INTO v_attempt_id;

  RETURN v_attempt_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_mock_test(p_attempt_id UUID, p_answers JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_attempt public.test_attempts%ROWTYPE;
  v_test public.tests%ROWTYPE;
  v_question RECORD;
  v_answer JSONB;
  v_selected_option UUID;
  v_correct BOOLEAN;
  v_awarded NUMERIC(6, 2);
  v_score NUMERIC(8, 2) := 0;
  v_correct_count INTEGER := 0;
  v_wrong_count INTEGER := 0;
  v_unattempted_count INTEGER := 0;
  v_question_count INTEGER := 0;
  v_percentage NUMERIC(5, 2);
  v_review JSONB;
BEGIN
  IF jsonb_typeof(p_answers) <> 'array' THEN
    RAISE EXCEPTION 'Answers must be supplied as a JSON array.';
  END IF;

  SELECT * INTO v_attempt
  FROM public.test_attempts
  WHERE id = p_attempt_id
    AND student_id = private.current_student_id()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test attempt was not found for this student.';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'This test attempt has already been submitted.';
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = v_attempt.test_id;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_answers) AS answers(answer)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.questions q
      WHERE q.id = NULLIF(answers.answer ->> 'question_id', '')::UUID
        AND q.test_id = v_attempt.test_id
    )
  ) THEN
    RAISE EXCEPTION 'An answer references a question outside this test.';
  END IF;

  IF (
    SELECT count(*) FROM jsonb_array_elements(p_answers)
  ) <> (
    SELECT count(DISTINCT answers.answer ->> 'question_id') FROM jsonb_array_elements(p_answers) AS answers(answer)
  ) THEN
    RAISE EXCEPTION 'Duplicate answers were supplied for a question.';
  END IF;

  FOR v_question IN
    SELECT id, marks, negative_marks
    FROM public.questions
    WHERE test_id = v_attempt.test_id
    ORDER BY display_order, id
  LOOP
    v_question_count := v_question_count + 1;
    v_answer := NULL;
    v_selected_option := NULL;
    v_correct := NULL;
    v_awarded := 0;

    SELECT answers.answer INTO v_answer
    FROM jsonb_array_elements(p_answers) AS answers(answer)
    WHERE answers.answer ->> 'question_id' = v_question.id::TEXT
    LIMIT 1;

    IF v_answer IS NOT NULL THEN
      v_selected_option := NULLIF(v_answer ->> 'selected_option_id', '')::UUID;
    END IF;

    IF v_selected_option IS NOT NULL THEN
      SELECT is_correct INTO v_correct
      FROM public.options
      WHERE id = v_selected_option AND question_id = v_question.id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'A selected option does not belong to its question.';
      END IF;

      IF v_correct THEN
        v_correct_count := v_correct_count + 1;
        v_awarded := v_question.marks;
      ELSE
        v_wrong_count := v_wrong_count + 1;
        v_awarded := -v_question.negative_marks;
      END IF;
    ELSE
      v_unattempted_count := v_unattempted_count + 1;
    END IF;

    v_score := v_score + v_awarded;
    INSERT INTO public.student_answers (attempt_id, question_id, selected_option_id, is_correct, marks_awarded)
    VALUES (v_attempt.id, v_question.id, v_selected_option, v_correct, v_awarded)
    ON CONFLICT (attempt_id, question_id) DO UPDATE
      SET selected_option_id = EXCLUDED.selected_option_id,
          is_correct = EXCLUDED.is_correct,
          marks_awarded = EXCLUDED.marks_awarded;
  END LOOP;

  IF v_question_count = 0 THEN
    RAISE EXCEPTION 'This test has no questions.';
  END IF;

  v_percentage := ROUND((v_score / v_test.total_marks) * 100, 2);

  UPDATE public.test_attempts
  SET submitted_at = now(),
      status = 'evaluated',
      total_score = v_score,
      correct_count = v_correct_count,
      wrong_count = v_wrong_count,
      unattempted_count = v_unattempted_count,
      percentage = v_percentage
  WHERE id = v_attempt.id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'question_id', q.id,
    'is_correct', answer.is_correct,
    'selected_option_id', answer.selected_option_id,
    'correct_option_id', (
      SELECT option.id FROM public.options option
      WHERE option.question_id = q.id AND option.is_correct = TRUE
      LIMIT 1
    ),
    'explanation', q.explanation
  ) ORDER BY q.display_order, q.id), '[]'::JSONB)
  INTO v_review
  FROM public.questions q
  LEFT JOIN public.student_answers answer
    ON answer.question_id = q.id AND answer.attempt_id = v_attempt.id
  WHERE q.test_id = v_attempt.test_id;

  RETURN jsonb_build_object(
    'score', v_score,
    'correct', v_correct_count,
    'wrong', v_wrong_count,
    'unattempted', v_unattempted_count,
    'pct', v_percentage,
    'answers', v_review
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_available_test_questions(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_mock_test(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_mock_test(UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_available_test_questions(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_mock_test(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_mock_test(UUID, JSONB) TO authenticated;
