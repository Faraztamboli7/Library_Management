-- Optional enhancement migration for notification metadata & webhook logs.
-- Existing notifications and notification_recipients tables work with or without this migration.

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_type VARCHAR(60),
  ADD COLUMN IF NOT EXISTS action_url TEXT,
  ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(180);

CREATE TABLE IF NOT EXISTS public.notification_webhook_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID REFERENCES public.notifications(id) ON DELETE SET NULL,
  channel VARCHAR(30) NOT NULL DEFAULT 'webhook',
  event_type VARCHAR(60) NOT NULL,
  status_code INTEGER,
  attempts SMALLINT NOT NULL DEFAULT 1,
  success BOOLEAN NOT NULL DEFAULT FALSE,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
