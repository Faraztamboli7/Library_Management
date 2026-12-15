CREATE OR REPLACE FUNCTION public.create_branch_with_facilities(
  p_branch_data JSONB,
  p_floors JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_branch_id UUID;
  v_floor JSONB;
  v_hall JSONB;
  v_floor_id UUID;
  v_hall_id UUID;
  v_floor_number INTEGER;
  v_hall_name TEXT;
  v_seat_count INTEGER;
  v_start_num BIGINT;
  v_prefix TEXT;
  v_seat_type TEXT;
  v_open_time TIME;
  v_close_time TIME;
BEGIN
  IF NOT private.is_owner() THEN
    RAISE EXCEPTION 'Only an Owner can create a branch.';
  END IF;

  IF jsonb_typeof(p_branch_data) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Branch details must be supplied.';
  END IF;

  IF jsonb_typeof(p_floors) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Floor configuration must be a JSON array.';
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

  INSERT INTO public.branches (
    owner_id,
    code,
    name,
    address,
    city,
    state,
    pincode,
    phone,
    email,
    manager_staff_id,
    is_active
  )
  VALUES (
    private.current_app_user_id(),
    NULLIF(BTRIM(p_branch_data ->> 'code'), ''),
    NULLIF(BTRIM(p_branch_data ->> 'name'), ''),
    NULLIF(BTRIM(p_branch_data ->> 'address'), ''),
    NULLIF(BTRIM(p_branch_data ->> 'city'), ''),
    COALESCE(NULLIF(BTRIM(p_branch_data ->> 'state'), ''), 'Maharashtra'),
    NULLIF(BTRIM(p_branch_data ->> 'pincode'), ''),
    NULLIF(BTRIM(p_branch_data ->> 'phone'), ''),
    NULLIF(BTRIM(p_branch_data ->> 'email'), ''),
    NULLIF(p_branch_data ->> 'manager_staff_id', '')::UUID,
    COALESCE((p_branch_data ->> 'is_active')::BOOLEAN, TRUE)
  )
  RETURNING id INTO v_branch_id;

  INSERT INTO public.branch_settings (branch_id)
  VALUES (v_branch_id);

  INSERT INTO public.branch_timings (branch_id, day_of_week, open_time, close_time, is_closed)
  SELECT v_branch_id, day_number, v_open_time, v_close_time, FALSE
  FROM generate_series(0, 6) AS days(day_number);

  FOR v_floor IN
    SELECT floor_config
    FROM jsonb_array_elements(p_floors) AS floors(floor_config)
  LOOP
    IF COALESCE(v_floor ->> 'floor_number', '') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'Floor number must be a whole number from 0 to 32767.';
    END IF;

    v_floor_number := (v_floor ->> 'floor_number')::INTEGER;
    IF v_floor_number > 32767 THEN
      RAISE EXCEPTION 'Floor number must be a whole number from 0 to 32767.';
    END IF;

    IF NULLIF(BTRIM(v_floor ->> 'name'), '') IS NULL THEN
      RAISE EXCEPTION 'Every configured floor requires a name.';
    END IF;

    IF jsonb_typeof(v_floor -> 'halls') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Each floor must contain a study halls array.';
    END IF;
    IF jsonb_array_length(v_floor -> 'halls') = 0 THEN
      RAISE EXCEPTION 'Each configured floor must contain at least one study hall.';
    END IF;

    INSERT INTO public.floors (branch_id, floor_number, name)
    VALUES (v_branch_id, v_floor_number::SMALLINT, BTRIM(v_floor ->> 'name'))
    RETURNING id INTO v_floor_id;

    FOR v_hall IN
      SELECT hall_config
      FROM jsonb_array_elements(v_floor -> 'halls') AS halls(hall_config)
    LOOP
      v_hall_name := NULLIF(BTRIM(v_hall ->> 'name'), '');
      IF v_hall_name IS NULL THEN
        RAISE EXCEPTION 'Every study hall requires a name.';
      END IF;

      IF COALESCE(v_hall ->> 'seat_count', '') !~ '^[0-9]+$'
        OR COALESCE(v_hall ->> 'start_num', '') !~ '^[0-9]+$' THEN
        RAISE EXCEPTION 'Seat count and starting seat number must be whole numbers.';
      END IF;

      v_seat_count := (v_hall ->> 'seat_count')::INTEGER;
      v_start_num := (v_hall ->> 'start_num')::BIGINT;
      v_prefix := COALESCE(v_hall ->> 'prefix', '');
      v_seat_type := COALESCE(NULLIF(v_hall ->> 'seat_type', ''), 'regular');

      IF v_seat_count < 1 OR v_seat_count > 10000 OR v_start_num < 1 THEN
        RAISE EXCEPTION 'Seat count must be 1 to 10000 and the starting number must be positive.';
      END IF;
      IF v_seat_type NOT IN ('regular', 'power_outlet', 'cabin') THEN
        RAISE EXCEPTION 'Seat type must be regular, power outlet, or cabin.';
      END IF;
      IF char_length(BTRIM(v_prefix) || (v_start_num + v_seat_count - 1)::TEXT) > 30 THEN
        RAISE EXCEPTION 'Generated seat numbers cannot exceed 30 characters.';
      END IF;

      INSERT INTO public.study_halls (
        branch_id,
        floor_id,
        name,
        total_capacity,
        has_ac,
        has_wifi
      )
      VALUES (
        v_branch_id,
        v_floor_id,
        v_hall_name,
        v_seat_count,
        COALESCE((v_hall ->> 'has_ac')::BOOLEAN, TRUE),
        COALESCE((v_hall ->> 'has_wifi')::BOOLEAN, TRUE)
      )
      RETURNING id INTO v_hall_id;

      INSERT INTO public.seats (branch_id, study_hall_id, seat_number, seat_type, current_status)
      SELECT
        v_branch_id,
        v_hall_id,
        BTRIM(v_prefix) || (v_start_num + seat_offset)::TEXT,
        v_seat_type,
        'available'
      FROM generate_series(0::BIGINT, v_seat_count::BIGINT - 1) AS seat_offsets(seat_offset);
    END LOOP;
  END LOOP;

  RETURN v_branch_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_branch_with_facilities(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_branch_with_facilities(JSONB, JSONB) TO authenticated;
