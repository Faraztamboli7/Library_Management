-- Remove duplicate active subscriptions (e.g. Aarav Joshi's extra active subscription)
-- and enforce a single active subscription per student at the database level.

WITH ranked_active AS (
  SELECT
    id,
    student_id,
    ROW_NUMBER() OVER (
      PARTITION BY student_id
      ORDER BY end_date DESC, created_at DESC, id DESC
    ) AS rn
  FROM public.memberships
  WHERE status = 'active'
)
DELETE FROM public.memberships
WHERE id IN (
  SELECT id FROM ranked_active WHERE rn > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_memberships_one_active_per_student
  ON public.memberships (student_id)
  WHERE status = 'active';
