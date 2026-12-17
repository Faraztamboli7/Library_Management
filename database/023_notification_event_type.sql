ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_type VARCHAR(60);

UPDATE public.notifications
SET event_type = notification_type
WHERE event_type IS NULL;
