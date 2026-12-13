ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS age SMALLINT CHECK (age IS NULL OR age BETWEEN 3 AND 120);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'student-avatars',
  'student-avatars',
  TRUE,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "student_avatars_public_read" ON storage.objects;
CREATE POLICY "student_avatars_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'student-avatars');

DROP POLICY IF EXISTS "student_avatars_branch_insert" ON storage.objects;
CREATE POLICY "student_avatars_branch_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'student-avatars'
    AND (
      private.is_owner()
      OR private.is_staff_for_branch((storage.foldername(name))[1]::UUID)
    )
  );

DROP POLICY IF EXISTS "student_avatars_branch_update" ON storage.objects;
CREATE POLICY "student_avatars_branch_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'student-avatars'
    AND (
      private.is_owner()
      OR private.is_staff_for_branch((storage.foldername(name))[1]::UUID)
    )
  )
  WITH CHECK (
    bucket_id = 'student-avatars'
    AND (
      private.is_owner()
      OR private.is_staff_for_branch((storage.foldername(name))[1]::UUID)
    )
  );

DROP POLICY IF EXISTS "student_avatars_branch_delete" ON storage.objects;
CREATE POLICY "student_avatars_branch_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'student-avatars'
    AND (
      private.is_owner()
      OR private.is_staff_for_branch((storage.foldername(name))[1]::UUID)
    )
  );

NOTIFY pgrst, 'reload schema';
