-- Set default daily overdue fine to ₹200/day and automatically sync overdue fines after due_date passes.

ALTER TABLE public.branch_settings
  ALTER COLUMN daily_fine_amount SET DEFAULT 200.00;

UPDATE public.branch_settings
SET daily_fine_amount = 200.00
WHERE daily_fine_amount = 10.00;

CREATE OR REPLACE FUNCTION public.sync_overdue_book_fines(
  p_branch_id UUID DEFAULT NULL,
  p_student_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_circ RECORD;
  v_daily_fine NUMERIC;
  v_days_late INTEGER;
  v_fine_amount NUMERIC;
  v_existing_fine_id UUID;
  v_updated_count INTEGER := 0;
BEGIN
  FOR v_circ IN
    SELECT
      bc.id,
      bc.branch_id,
      bc.student_id,
      bc.due_date,
      bc.status,
      COALESCE(bs.daily_fine_amount, 200.00) AS daily_fine_amount
    FROM public.book_circulations bc
    LEFT JOIN public.branch_settings bs ON bs.branch_id = bc.branch_id
    WHERE bc.status IN ('issued', 'overdue')
      AND bc.returned_at IS NULL
      AND bc.due_date < CURRENT_DATE
      AND (p_branch_id IS NULL OR bc.branch_id = p_branch_id)
      AND (p_student_id IS NULL OR bc.student_id = p_student_id)
  LOOP
    IF v_circ.status = 'issued' THEN
      UPDATE public.book_circulations
      SET status = 'overdue'
      WHERE id = v_circ.id;
    END IF;

    v_days_late := GREATEST(0, CURRENT_DATE - v_circ.due_date);
    v_daily_fine := COALESCE(v_circ.daily_fine_amount, 200.00);
    v_fine_amount := v_days_late * v_daily_fine;

    IF v_fine_amount > 0 THEN
      SELECT id INTO v_existing_fine_id
      FROM public.book_fines
      WHERE circulation_id = v_circ.id
        AND fine_reason = 'overdue'
      ORDER BY created_at DESC
      LIMIT 1;

      IF v_existing_fine_id IS NULL THEN
        INSERT INTO public.book_fines (branch_id, circulation_id, student_id, fine_reason, amount, status)
        VALUES (v_circ.branch_id, v_circ.id, v_circ.student_id, 'overdue', v_fine_amount, 'unpaid');
        v_updated_count := v_updated_count + 1;
      ELSE
        UPDATE public.book_fines
        SET amount = v_fine_amount
        WHERE id = v_existing_fine_id
          AND status = 'unpaid'
          AND amount IS DISTINCT FROM v_fine_amount;
        IF FOUND THEN
          v_updated_count := v_updated_count + 1;
        END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN v_updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_overdue_book_fines(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_overdue_book_fines(UUID, UUID) TO authenticated;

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
  v_daily_fine NUMERIC := 200.00;
  v_days_late INTEGER := 0;
  v_fine_amount NUMERIC := 0;
  v_user_id UUID;
  v_existing_fine_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM public.users WHERE auth_user_id = auth.uid() LIMIT 1;

  SELECT * INTO v_circ FROM public.book_circulations WHERE id = p_circulation_id FOR UPDATE;
  IF v_circ IS NULL OR v_circ.status = 'returned' THEN
    RAISE EXCEPTION 'Circulation record not found or already returned.';
  END IF;

  SELECT COALESCE(daily_fine_amount, 200.00) INTO v_daily_fine
  FROM public.branch_settings WHERE branch_id = v_circ.branch_id;

  v_days_late := GREATEST(0, CURRENT_DATE - v_circ.due_date);
  v_fine_amount := v_days_late * COALESCE(v_daily_fine, 200.00);

  UPDATE public.book_circulations
  SET returned_at = now(), status = 'returned', returned_to = v_user_id
  WHERE id = p_circulation_id;

  UPDATE public.book_copies
  SET availability_status = CASE WHEN p_condition IN ('damaged', 'lost') THEN 'maintenance' ELSE 'available' END,
      condition = p_condition
  WHERE id = v_circ.book_copy_id;

  IF v_fine_amount > 0 THEN
    SELECT id INTO v_existing_fine_id
    FROM public.book_fines
    WHERE circulation_id = p_circulation_id
      AND fine_reason = 'overdue'
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_existing_fine_id IS NULL THEN
      INSERT INTO public.book_fines (branch_id, circulation_id, student_id, fine_reason, amount, status)
      VALUES (v_circ.branch_id, p_circulation_id, v_circ.student_id, 'overdue', v_fine_amount, 'unpaid');
    ELSE
      UPDATE public.book_fines
      SET amount = v_fine_amount
      WHERE id = v_existing_fine_id
        AND status = 'unpaid';
    END IF;
  END IF;

  RETURN v_fine_amount;
END;
$$;

NOTIFY pgrst, 'reload schema';
