CREATE OR REPLACE FUNCTION public.update_branch_with_facilities(
  p_branch_id UUID,
  p_branch_data JSONB,
  p_floors JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_floor JSONB;
  v_hall JSONB;
  v_seat JSONB;
  v_floor_id UUID;
  v_hall_id UUID;
  v_seat_id UUID;
  v_floor_number INTEGER;
  v_seat_number TEXT;
  v_seat_type TEXT;
  v_open_time TIME;
  v_close_time TIME;
  v_ids UUID[];
  v_missing_ids UUID[];
BEGIN
  IF NOT private.is_owner() THEN
    RAISE EXCEPTION 'Only an Owner can update a branch.';
  END IF;

  IF p_branch_id IS NULL
    OR jsonb_typeof(p_branch_data) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_floors) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Branch and floor configuration are required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = p_branch_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Branch not found.';
  END IF;

  IF NULLIF(BTRIM(p_branch_data ->> 'code'), '') IS NULL
    OR NULLIF(BTRIM(p_branch_data ->> 'name'), '') IS NULL
    OR NULLIF(BTRIM(p_branch_data ->> 'address'), '') IS NULL
    OR NULLIF(BTRIM(p_branch_data ->> 'city'), '') IS NULL THEN
    RAISE EXCEPTION 'Branch code, name, address, and city are required.';
  END IF;

  v_open_time := NULLIF(p_branch_data ->> 'open_time', '')::TIME;
  v_close_time := NULLIF(p_branch_data ->> 'close_time', '')::TIME;
  IF v_open_time IS NULL OR v_close_time IS NULL OR v_close_time <= v_open_time THEN
    RAISE EXCEPTION 'Branch closing time must be later than opening time.';
  END IF;

  UPDATE public.branches
  SET code = BTRIM(p_branch_data ->> 'code'),
      name = BTRIM(p_branch_data ->> 'name'),
      address = BTRIM(p_branch_data ->> 'address'),
      city = BTRIM(p_branch_data ->> 'city'),
      state = COALESCE(NULLIF(BTRIM(p_branch_data ->> 'state'), ''), 'Maharashtra'),
      pincode = NULLIF(BTRIM(p_branch_data ->> 'pincode'), ''),
      phone = NULLIF(BTRIM(p_branch_data ->> 'phone'), ''),
      email = NULLIF(BTRIM(p_branch_data ->> 'email'), ''),
      manager_staff_id = NULLIF(p_branch_data ->> 'manager_staff_id', '')::UUID,
      is_active = COALESCE((p_branch_data ->> 'is_active')::BOOLEAN, TRUE)
  WHERE id = p_branch_id;

  INSERT INTO public.branch_settings (branch_id)
  VALUES (p_branch_id)
  ON CONFLICT (branch_id) DO NOTHING;

  INSERT INTO public.branch_timings (branch_id, day_of_week, open_time, close_time, is_closed)
  SELECT p_branch_id, days.day_number, v_open_time, v_close_time, FALSE
  FROM generate_series(0, 6) AS days(day_number)
  ON CONFLICT (branch_id, day_of_week)
  DO UPDATE SET open_time = EXCLUDED.open_time, close_time = EXCLUDED.close_time, is_closed = FALSE;

  FOR v_floor IN SELECT floor_config FROM jsonb_array_elements(p_floors) AS floors(floor_config)
  LOOP
    IF COALESCE(v_floor ->> 'floor_number', '') !~ '^[0-9]+$'
      OR (v_floor ->> 'floor_number')::INTEGER > 32767
      OR NULLIF(BTRIM(v_floor ->> 'name'), '') IS NULL
      OR jsonb_typeof(v_floor -> 'halls') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Each floor needs a valid number, name, and halls array.';
    END IF;

    v_floor_number := (v_floor ->> 'floor_number')::INTEGER;
    v_floor_id := NULLIF(v_floor ->> 'id', '')::UUID;
    IF v_floor_id IS NULL THEN
      INSERT INTO public.floors (branch_id, floor_number, name)
      VALUES (p_branch_id, v_floor_number::SMALLINT, BTRIM(v_floor ->> 'name'))
      RETURNING id INTO v_floor_id;
    ELSE
      UPDATE public.floors
      SET floor_number = v_floor_number::SMALLINT, name = BTRIM(v_floor ->> 'name')
      WHERE id = v_floor_id AND branch_id = p_branch_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'A floor does not belong to this branch.'; END IF;
    END IF;

    FOR v_hall IN SELECT hall_config FROM jsonb_array_elements(v_floor -> 'halls') AS halls(hall_config)
    LOOP
      IF NULLIF(BTRIM(v_hall ->> 'name'), '') IS NULL
        OR COALESCE(v_hall ->> 'total_capacity', '') !~ '^[0-9]+$'
        OR (v_hall ->> 'total_capacity')::INTEGER < 1 THEN
        RAISE EXCEPTION 'Every study hall requires a name and a positive capacity.';
      END IF;

      v_hall_id := NULLIF(v_hall ->> 'id', '')::UUID;
      IF v_hall_id IS NULL THEN
        INSERT INTO public.study_halls (branch_id, floor_id, name, total_capacity, has_ac, has_wifi)
        VALUES (
          p_branch_id, v_floor_id, BTRIM(v_hall ->> 'name'),
          (v_hall ->> 'total_capacity')::INTEGER,
          COALESCE((v_hall ->> 'has_ac')::BOOLEAN, FALSE),
          COALESCE((v_hall ->> 'has_wifi')::BOOLEAN, FALSE)
        )
        RETURNING id INTO v_hall_id;
      ELSE
        UPDATE public.study_halls
        SET floor_id = v_floor_id,
            name = BTRIM(v_hall ->> 'name'),
            total_capacity = (v_hall ->> 'total_capacity')::INTEGER,
            has_ac = COALESCE((v_hall ->> 'has_ac')::BOOLEAN, FALSE),
            has_wifi = COALESCE((v_hall ->> 'has_wifi')::BOOLEAN, FALSE)
        WHERE id = v_hall_id AND branch_id = p_branch_id AND deleted_at IS NULL;
        IF NOT FOUND THEN RAISE EXCEPTION 'A study hall does not belong to this branch.'; END IF;
      END IF;

      FOR v_seat IN SELECT seat_config FROM jsonb_array_elements(v_hall -> 'seats') AS seats(seat_config)
      LOOP
        v_seat_number := NULLIF(BTRIM(v_seat ->> 'seat_number'), '');
        v_seat_type := COALESCE(NULLIF(v_seat ->> 'seat_type', ''), 'regular');
        IF v_seat_number IS NULL OR char_length(v_seat_number) > 30
          OR v_seat_type NOT IN ('regular', 'power_outlet', 'cabin') THEN
          RAISE EXCEPTION 'Each seat needs a valid number and supported seat type.';
        END IF;

        v_seat_id := NULLIF(v_seat ->> 'id', '')::UUID;
        IF v_seat_id IS NULL THEN
          INSERT INTO public.seats (branch_id, study_hall_id, seat_number, seat_type, current_status)
          VALUES (p_branch_id, v_hall_id, v_seat_number, v_seat_type, 'available');
        ELSE
          IF NOT EXISTS (
            SELECT 1 FROM public.seats
            WHERE id = v_seat_id AND branch_id = p_branch_id AND study_hall_id = v_hall_id AND deleted_at IS NULL
          ) THEN
            RAISE EXCEPTION 'A seat does not belong to this study hall.';
          END IF;
          IF EXISTS (
            SELECT 1 FROM public.seats
            WHERE id = v_seat_id AND deleted_at IS NULL
              AND (seat_number IS DISTINCT FROM v_seat_number OR seat_type IS DISTINCT FROM v_seat_type)
              AND (
                current_status IN ('occupied', 'reserved')
                OR EXISTS (SELECT 1 FROM public.seat_allocations WHERE seat_id = v_seat_id)
                OR EXISTS (SELECT 1 FROM public.student_attendance WHERE seat_id = v_seat_id)
                OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE requested_seat_id = v_seat_id)
                OR EXISTS (
                  SELECT 1 FROM public.seat_change_requests
                  WHERE current_allocation_id IN (SELECT id FROM public.seat_allocations WHERE seat_id = v_seat_id)
                )
              )
          ) THEN
            RAISE EXCEPTION 'Seat % has allocation, attendance, or change-request history and cannot be changed.', v_seat_number;
          END IF;
          UPDATE public.seats
          SET seat_number = v_seat_number, seat_type = v_seat_type
          WHERE id = v_seat_id;
        END IF;
      END LOOP;

      SELECT COALESCE(array_agg((seat_config ->> 'id')::UUID), ARRAY[]::UUID[])
      INTO v_ids
      FROM jsonb_array_elements(v_hall -> 'seats') AS seats(seat_config)
      WHERE NULLIF(seat_config ->> 'id', '') IS NOT NULL;

      SELECT COALESCE(array_agg(s.id), ARRAY[]::UUID[])
      INTO v_missing_ids
      FROM public.seats s
      WHERE s.study_hall_id = v_hall_id AND s.deleted_at IS NULL AND NOT (s.id = ANY(v_ids));

      IF EXISTS (
        SELECT 1
        FROM public.seats s
        WHERE s.id = ANY(v_missing_ids)
          AND (
            s.current_status IN ('occupied', 'reserved')
            OR EXISTS (SELECT 1 FROM public.seat_allocations WHERE seat_id = s.id)
            OR EXISTS (SELECT 1 FROM public.student_attendance WHERE seat_id = s.id)
            OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE requested_seat_id = s.id)
            OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE current_allocation_id IN (SELECT id FROM public.seat_allocations WHERE seat_id = s.id))
          )
      ) THEN
        RAISE EXCEPTION 'Seats with allocation, attendance, booking, or change-request history cannot be deleted.';
      END IF;

      DELETE FROM public.seats WHERE id = ANY(v_missing_ids) AND deleted_at IS NULL;
    END LOOP;

    SELECT COALESCE(array_agg((hall_config ->> 'id')::UUID), ARRAY[]::UUID[])
    INTO v_ids
    FROM jsonb_array_elements(v_floor -> 'halls') AS halls(hall_config)
    WHERE NULLIF(hall_config ->> 'id', '') IS NOT NULL;

    SELECT COALESCE(array_agg(h.id), ARRAY[]::UUID[])
    INTO v_missing_ids
    FROM public.study_halls h
    WHERE h.floor_id = v_floor_id AND h.deleted_at IS NULL AND NOT (h.id = ANY(v_ids));

    IF EXISTS (
      SELECT 1 FROM public.seats s
      WHERE s.study_hall_id IN (SELECT unnest(v_missing_ids))
        AND (
          s.current_status IN ('occupied', 'reserved')
          OR EXISTS (SELECT 1 FROM public.seat_allocations WHERE seat_id = s.id)
          OR EXISTS (SELECT 1 FROM public.student_attendance WHERE seat_id = s.id)
          OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE requested_seat_id = s.id)
          OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE current_allocation_id IN (SELECT id FROM public.seat_allocations WHERE seat_id = s.id))
        )
    ) THEN
      RAISE EXCEPTION 'This study hall contains seats with allocation or attendance history and cannot be deleted.';
    END IF;

    DELETE FROM public.seats WHERE study_hall_id IN (SELECT unnest(v_missing_ids)) AND deleted_at IS NULL;
    DELETE FROM public.study_halls WHERE id = ANY(v_missing_ids);
  END LOOP;

  SELECT COALESCE(array_agg((floor_config ->> 'id')::UUID), ARRAY[]::UUID[])
  INTO v_ids
  FROM jsonb_array_elements(p_floors) AS floors(floor_config)
  WHERE NULLIF(floor_config ->> 'id', '') IS NOT NULL;

  SELECT COALESCE(array_agg(f.id), ARRAY[]::UUID[])
  INTO v_missing_ids
  FROM public.floors f
  WHERE f.branch_id = p_branch_id AND NOT (f.id = ANY(v_ids));

  IF EXISTS (
    SELECT 1 FROM public.study_halls h
    JOIN public.seats s ON s.study_hall_id = h.id
    WHERE h.floor_id IN (SELECT unnest(v_missing_ids))
      AND (
        s.current_status IN ('occupied', 'reserved')
        OR EXISTS (SELECT 1 FROM public.seat_allocations WHERE seat_id = s.id)
        OR EXISTS (SELECT 1 FROM public.student_attendance WHERE seat_id = s.id)
        OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE requested_seat_id = s.id)
        OR EXISTS (SELECT 1 FROM public.seat_change_requests WHERE current_allocation_id IN (SELECT id FROM public.seat_allocations WHERE seat_id = s.id))
      )
  ) THEN
    RAISE EXCEPTION 'This floor contains seats with allocation or attendance history and cannot be deleted.';
  END IF;

  DELETE FROM public.seats
  WHERE study_hall_id IN (SELECT id FROM public.study_halls WHERE floor_id = ANY(v_missing_ids))
    AND deleted_at IS NULL;
  DELETE FROM public.study_halls WHERE floor_id = ANY(v_missing_ids);
  DELETE FROM public.floors WHERE id = ANY(v_missing_ids);

  RETURN p_branch_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_branch_with_facilities(UUID, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_branch_with_facilities(UUID, JSONB, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';
