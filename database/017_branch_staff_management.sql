-- Add optional branch manager assignment and staff contact address.
ALTER TABLE public.branches
  ADD COLUMN manager_staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL;

ALTER TABLE public.users
  ADD COLUMN address TEXT;
