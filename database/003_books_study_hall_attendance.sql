-- ============================================================================
-- 003_books_study_hall_attendance.sql
-- Book Management, Study Halls & Seats (No Double Booking), Student Attendance
-- ============================================================================

-- ============================================================================
-- 6. BOOK MANAGEMENT
-- ============================================================================

CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.authors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  biography TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_authors_updated_at
  BEFORE UPDATE ON public.authors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.publishers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL UNIQUE,
  contact_info TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_publishers_updated_at
  BEFORE UPDATE ON public.publishers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  isbn VARCHAR(30) UNIQUE,
  title VARCHAR(255) NOT NULL,
  subtitle VARCHAR(255),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  author_id UUID REFERENCES public.authors(id) ON DELETE SET NULL,
  publisher_id UUID REFERENCES public.publishers(id) ON DELETE SET NULL,
  edition VARCHAR(50),
  publication_year SMALLINT,
  language VARCHAR(50) NOT NULL DEFAULT 'Marathi',
  mrp NUMERIC(10, 2) CHECK (mrp >= 0),
  rental_price_per_day NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rental_price_per_day >= 0),
  sale_price NUMERIC(10, 2) CHECK (sale_price >= 0),
  is_mpsc_recommended BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_books_updated_at
  BEFORE UPDATE ON public.books
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Tracks physical book stock branch-wise
CREATE TABLE public.book_copies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  barcode VARCHAR(60) NOT NULL UNIQUE,
  rack_location VARCHAR(60),
  condition VARCHAR(20) NOT NULL DEFAULT 'good'
    CHECK (condition IN ('new', 'good', 'fair', 'damaged', 'lost')),
  availability_status VARCHAR(20) NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'issued', 'reserved', 'rented', 'sold', 'maintenance')),
  acquired_at DATE NOT NULL DEFAULT CURRENT_DATE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_book_copies_updated_at
  BEFORE UPDATE ON public.book_copies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.book_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  supplier_name VARCHAR(150) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(10, 2) NOT NULL CHECK (unit_cost >= 0),
  total_cost NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_cost) STORED,
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_no VARCHAR(60),
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_book_purchases_updated_at
  BEFORE UPDATE ON public.book_purchases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Merged book_issues, book_returns, and book_rentals into book_circulations
CREATE TABLE public.book_circulations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  book_copy_id UUID NOT NULL REFERENCES public.book_copies(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  circulation_type VARCHAR(20) NOT NULL DEFAULT 'issue'
    CHECK (circulation_type IN ('issue', 'rental')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_date DATE NOT NULL,
  returned_at TIMESTAMPTZ,
  rental_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rental_fee >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'issued'
    CHECK (status IN ('issued', 'returned', 'overdue', 'lost')),
  issued_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  returned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_book_circulations_updated_at
  BEFORE UPDATE ON public.book_circulations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.book_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'fulfilled', 'cancelled', 'expired')),
  reserved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  fulfilled_copy_id UUID REFERENCES public.book_copies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_book_reservations_updated_at
  BEFORE UPDATE ON public.book_reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. STUDY HALL MANAGEMENT
-- ============================================================================

CREATE TABLE public.floors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  floor_number SMALLINT NOT NULL,
  name VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, floor_number)
);

CREATE TRIGGER trg_floors_updated_at
  BEFORE UPDATE ON public.floors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.study_halls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  floor_id UUID NOT NULL REFERENCES public.floors(id) ON DELETE RESTRICT,
  name VARCHAR(120) NOT NULL,
  total_capacity INTEGER NOT NULL CHECK (total_capacity > 0),
  has_ac BOOLEAN NOT NULL DEFAULT TRUE,
  has_wifi BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, name)
);

CREATE TRIGGER trg_study_halls_updated_at
  BEFORE UPDATE ON public.study_halls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  study_hall_id UUID NOT NULL REFERENCES public.study_halls(id) ON DELETE CASCADE,
  seat_number VARCHAR(30) NOT NULL,
  seat_type VARCHAR(30) NOT NULL DEFAULT 'regular'
    CHECK (seat_type IN ('regular', 'power_outlet', 'cabin')),
  current_status VARCHAR(20) NOT NULL DEFAULT 'available'
    CHECK (current_status IN ('available', 'occupied', 'reserved', 'maintenance')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (study_hall_id, seat_number)
);

CREATE TRIGGER trg_seats_updated_at
  BEFORE UPDATE ON public.seats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Merged seat_bookings + seat_allocations with Exclusion Constraint to prevent double booking
CREATE TABLE public.seat_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  seat_id UUID NOT NULL REFERENCES public.seats(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  allocation_type VARCHAR(30) NOT NULL DEFAULT 'monthly_allocation'
    CHECK (allocation_type IN ('daily_booking', 'monthly_allocation')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  status VARCHAR(20) NOT NULL DEFAULT 'booked'
    CHECK (status IN ('booked', 'active', 'completed', 'cancelled', 'no_show')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  EXCLUDE USING gist (
    seat_id WITH =,
    daterange(start_date, end_date, '[]') WITH &&
  ) WHERE (status IN ('booked', 'active'))
);

CREATE TRIGGER trg_seat_allocations_updated_at
  BEFORE UPDATE ON public.seat_allocations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.seat_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  current_allocation_id UUID NOT NULL REFERENCES public.seat_allocations(id) ON DELETE CASCADE,
  requested_seat_id UUID NOT NULL REFERENCES public.seats(id) ON DELETE RESTRICT,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_seat_change_requests_updated_at
  BEFORE UPDATE ON public.seat_change_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. ATTENDANCE (Merged student_attendance + check_in + check_out)
-- ============================================================================

CREATE TABLE public.student_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  seat_id UUID REFERENCES public.seats(id) ON DELETE SET NULL,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_out_at TIMESTAMPTZ,
  check_in_method VARCHAR(20) NOT NULL DEFAULT 'qr'
    CHECK (check_in_method IN ('qr', 'biometric', 'manual')),
  status VARCHAR(20) NOT NULL DEFAULT 'checked_in'
    CHECK (status IN ('checked_in', 'checked_out')),
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out_at IS NULL OR check_out_at >= check_in_at)
);

CREATE TRIGGER trg_student_attendance_updated_at
  BEFORE UPDATE ON public.student_attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically update seat status on check-in / check-out
CREATE OR REPLACE FUNCTION public.sync_seat_status_on_attendance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.seat_id IS NOT NULL AND NEW.check_out_at IS NULL THEN
      UPDATE public.seats
      SET current_status = 'occupied'
      WHERE id = NEW.seat_id AND current_status <> 'maintenance';
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.check_out_at IS NULL AND NEW.check_out_at IS NOT NULL AND NEW.seat_id IS NOT NULL THEN
      UPDATE public.seats
      SET current_status = 'available'
      WHERE id = NEW.seat_id AND current_status = 'occupied';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_sync_seat
  AFTER INSERT OR UPDATE OF check_out_at ON public.student_attendance
  FOR EACH ROW EXECUTE FUNCTION public.sync_seat_status_on_attendance();
