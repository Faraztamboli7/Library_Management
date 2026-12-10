-- ============================================================================
-- 011_staff_register_student_rls.sql
-- Allow Librarians/Staff to create & view student user records for registration
-- ============================================================================

DROP POLICY IF EXISTS "users_staff_select" ON public.users;
CREATE POLICY "users_staff_select" ON public.users FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.staff
    WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL
  ));

DROP POLICY IF EXISTS "users_staff_insert" ON public.users;
CREATE POLICY "users_staff_insert" ON public.users FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.staff
    WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL
  ));

DROP POLICY IF EXISTS "users_staff_update" ON public.users;
CREATE POLICY "users_staff_update" ON public.users FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.staff
    WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.staff
    WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL
  ));

DROP POLICY IF EXISTS "user_roles_staff_insert" ON public.user_roles;
CREATE POLICY "user_roles_staff_insert" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.staff
      WHERE user_id = private.current_app_user_id() AND deleted_at IS NULL
    )
    AND role_id = (SELECT id FROM public.roles WHERE code = 'student')
  );
