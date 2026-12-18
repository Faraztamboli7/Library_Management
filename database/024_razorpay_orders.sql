-- Razorpay online payment order tracking for idempotent verification and receipt display.

CREATE TABLE IF NOT EXISTS public.payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  payment_for VARCHAR(30) NOT NULL
    CHECK (payment_for IN ('membership', 'book_fine', 'locker')),
  reference_id UUID NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  razorpay_order_id VARCHAR(120) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(120) UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'paid', 'failed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_student ON public.payment_orders(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_orders_order_id ON public.payment_orders(razorpay_order_id);

CREATE TRIGGER trg_payment_orders_updated_at
  BEFORE UPDATE ON public.payment_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payment_orders_owner_all" ON public.payment_orders FOR ALL TO authenticated
  USING (private.is_owner()) WITH CHECK (private.is_owner());

CREATE POLICY "payment_orders_student_select" ON public.payment_orders FOR SELECT TO authenticated
  USING (student_id = private.current_student_id());

CREATE POLICY "payment_orders_staff_select" ON public.payment_orders FOR SELECT TO authenticated
  USING (private.is_staff_for_branch(branch_id));
