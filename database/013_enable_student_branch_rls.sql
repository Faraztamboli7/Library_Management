-- Restore branch-isolated student access after the global RLS disable migration.
-- Existing students_owner_all, students_staff_branch, and students_self_* policies
-- define owner, assigned-branch staff, and student-self access respectively.
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
