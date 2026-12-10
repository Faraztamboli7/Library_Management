-- ============================================================================
-- 006_seed_data.sql
-- Sample Testing Data for Multi-Branch Library & MPSC Study Hall System
-- ============================================================================

-- 1. Roles & Permissions
INSERT INTO public.roles (code, name, description) VALUES
  ('owner', 'Owner / Admin', 'Controls all branches and the complete system'),
  ('staff', 'Librarian / Staff', 'Manages daily operations of assigned branch'),
  ('student', 'Student', 'Uses library services, study halls, and MPSC exam preparation');

INSERT INTO public.permissions (code, module, description) VALUES
  ('branches.manage', 'branches', 'Create and manage branches and settings'),
  ('staff.manage', 'staff', 'Assign staff to branches and manage salaries'),
  ('students.approve', 'students', 'Approve or reject student registrations'),
  ('books.circulate', 'books', 'Issue, return, rent, and sell books'),
  ('seats.allocate', 'study_hall', 'Allocate seats and manage check-in/out'),
  ('finance.manage', 'finance', 'Collect payments, record expenses, issue refunds'),
  ('mpsc.manage', 'mpsc', 'Upload study materials and create mock tests');

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r.code = 'owner';

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.code IN ('books.circulate', 'seats.allocate', 'finance.manage')
WHERE r.code = 'staff';

-- 2. Payment Methods
INSERT INTO public.payment_methods (code, name, is_online) VALUES
  ('cash', 'Cash', FALSE),
  ('upi', 'UPI (QR / GPay / PhonePe)', TRUE),
  ('card', 'Debit / Credit Card', TRUE),
  ('razorpay', 'Razorpay Online', TRUE),
  ('netbanking', 'Net Banking', TRUE);

-- 3. Users (1 Owner, 2 Staff, 3 Students)
WITH inserted_users AS (
  INSERT INTO public.users (id, full_name, email, phone) VALUES
    ('11111111-1111-1111-1111-111111111101', 'Rajesh Deshmukh', 'owner@sahyadrilibrary.in', '+919822000001'),
    ('11111111-1111-1111-1111-111111111102', 'Sneha Kulkarni', 'sneha.pune@sahyadrilibrary.in', '+919822000002'),
    ('11111111-1111-1111-1111-111111111103', 'Vikram Patil', 'vikram.nashik@sahyadrilibrary.in', '+919822000003'),
    ('11111111-1111-1111-1111-111111111104', 'Aarav Joshi', 'aarav.joshi@student.in', '+919822000004'),
    ('11111111-1111-1111-1111-111111111105', 'Priya Shinde', 'priya.shinde@student.in', '+919822000005'),
    ('11111111-1111-1111-1111-111111111106', 'Omkar Pawar', 'omkar.pawar@student.in', '+919822000006')
  RETURNING id, email
)
INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT iu.id, r.id, '11111111-1111-1111-1111-111111111101'::uuid
FROM inserted_users iu
JOIN public.roles r ON (
  (iu.email = 'owner@sahyadrilibrary.in' AND r.code = 'owner') OR
  (iu.email IN ('sneha.pune@sahyadrilibrary.in', 'vikram.nashik@sahyadrilibrary.in') AND r.code = 'staff') OR
  (iu.email LIKE '%@student.in' AND r.code = 'student')
);

-- 4. Branches (Pune FC Road & Nashik College Road)
INSERT INTO public.branches (id, owner_id, code, name, address, city, pincode, phone, email) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'PUN-FC', 'Sahyadri Library - Pune FC Road', '3rd Floor, Dnyaneshwar Paduka Chowk, FC Road', 'Pune', '411004', '+912025550001', 'pune@sahyadrilibrary.in'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'NSK-CR', 'Sahyadri Library - Nashik College Road', '2nd Floor, Vidya Vikas Circle, College Road', 'Nashik', '422005', '+912532550002', 'nashik@sahyadrilibrary.in');

INSERT INTO public.branch_settings (branch_id, max_books_per_student, loan_duration_days, daily_fine_amount) VALUES
  ('22222222-2222-2222-2222-222222222201', 4, 14, 10.00),
  ('22222222-2222-2222-2222-222222222202', 3, 14, 10.00);

INSERT INTO public.branch_timings (branch_id, day_of_week, open_time, close_time, is_closed)
SELECT b.id, d, '06:00'::time, '23:00'::time, FALSE
FROM public.branches b CROSS JOIN generate_series(0, 6) AS d;

-- 5. Staff & Branch Assignments
INSERT INTO public.staff (id, user_id, primary_branch_id, employee_code, designation, joining_date, base_salary) VALUES
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111102', '22222222-2222-2222-2222-222222222201', 'EMP-PUN-01', 'Librarian', '2025-06-01', 28000.00),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111103', '22222222-2222-2222-2222-222222222202', 'EMP-NSK-01', 'Librarian', '2025-07-15', 26000.00);

INSERT INTO public.staff_branch_assignments (staff_id, branch_id, assigned_by, is_primary) VALUES
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', TRUE),
  ('33333333-3333-3333-3333-333333333302', '22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', TRUE);

-- 6. Batches & Membership Plans
INSERT INTO public.batches (id, branch_id, name, target_exam, start_date) VALUES
  ('44444444-4444-4444-4444-444444444401', '22222222-2222-2222-2222-222222222201', 'MPSC Rajyaseva 2027 Morning', 'MPSC Rajyaseva', '2026-11-01'),
  ('44444444-4444-4444-4444-444444444402', '22222222-2222-2222-2222-222222222202', 'MPSC Combine Group B/C', 'MPSC Combine', '2026-11-15');

INSERT INTO public.membership_plans (id, branch_id, name, plan_type, duration_days, price, is_customizable) VALUES
  ('55555555-5555-5555-5555-555555555501', NULL, 'MPSC Premium All-Access (Monthly)', 'mpsc_premium', 30, 1800.00, TRUE),
  ('55555555-5555-5555-5555-555555555502', NULL, 'Study Hall Reserved Seat (Monthly)', 'study_hall_only', 30, 1200.00, FALSE),
  ('55555555-5555-5555-5555-555555555503', NULL, 'Library Book Borrowing (Monthly)', 'library_only', 30, 500.00, FALSE);

INSERT INTO public.membership_features (plan_id, feature_key, feature_label, feature_value) VALUES
  ('55555555-5555-5555-5555-555555555501', 'reserved_seat', 'Reserved AC Study Hall Seat', 'Yes'),
  ('55555555-5555-5555-5555-555555555501', 'mock_tests', 'MPSC Mock Test Series', 'Unlimited'),
  ('55555555-5555-5555-5555-555555555501', 'book_limit', 'Simultaneous Book Issues', '4 Books');

-- 7. Students & Memberships
INSERT INTO public.students (id, user_id, branch_id, batch_id, enrollment_no, gender, target_exam, status) VALUES
  ('66666666-6666-6666-6666-666666666601', '11111111-1111-1111-1111-111111111104', '22222222-2222-2222-2222-222222222201', '44444444-4444-4444-4444-444444444401', 'SAH-PUN-2026-001', 'male', 'MPSC Rajyaseva', 'approved'),
  ('66666666-6666-6666-6666-666666666602', '11111111-1111-1111-1111-111111111105', '22222222-2222-2222-2222-222222222201', '44444444-4444-4444-4444-444444444401', 'SAH-PUN-2026-002', 'female', 'MPSC Rajyaseva', 'approved'),
  ('66666666-6666-6666-6666-666666666603', '11111111-1111-1111-1111-111111111106', '22222222-2222-2222-2222-222222222202', '44444444-4444-4444-4444-444444444402', 'SAH-NSK-2026-001', 'male', 'MPSC Combine', 'pending');

INSERT INTO public.student_registration_requests (student_id, branch_id, requested_plan_id, status, reviewed_by, reviewed_at) VALUES
  ('66666666-6666-6666-6666-666666666601', '22222222-2222-2222-2222-222222222201', '55555555-5555-5555-5555-555555555501', 'approved', '11111111-1111-1111-1111-111111111101', now()),
  ('66666666-6666-6666-6666-666666666603', '22222222-2222-2222-2222-222222222202', '55555555-5555-5555-5555-555555555502', 'pending', NULL, NULL);

INSERT INTO public.memberships (id, student_id, branch_id, plan_id, start_date, end_date, status, approved_by) VALUES
  ('77777777-7777-7777-7777-777777777701', '66666666-6666-6666-6666-666666666601', '22222222-2222-2222-2222-222222222201', '55555555-5555-5555-5555-555555555501', '2026-12-01', '2026-12-31', 'active', '11111111-1111-1111-1111-111111111101'),
  ('77777777-7777-7777-7777-777777777702', '66666666-6666-6666-6666-666666666602', '22222222-2222-2222-2222-222222222201', '55555555-5555-5555-5555-555555555502', '2026-12-01', '2026-12-31', 'active', '11111111-1111-1111-1111-111111111101');

-- 8. Study Halls, Floors, Seats & Allocations
INSERT INTO public.floors (id, branch_id, floor_number, name) VALUES
  ('88888888-8888-8888-8888-888888888801', '22222222-2222-2222-2222-222222222201', 3, '3rd Floor - Silent Zone'),
  ('88888888-8888-8888-8888-888888888802', '22222222-2222-2222-2222-222222222202', 2, '2nd Floor - Main Hall');

INSERT INTO public.study_halls (id, branch_id, floor_id, name, total_capacity, has_ac, has_wifi) VALUES
  ('99999999-9999-9999-9999-999999999901', '22222222-2222-2222-2222-222222222201', '88888888-8888-8888-8888-888888888801', 'Pune Hall A (MPSC)', 60, TRUE, TRUE),
  ('99999999-9999-9999-9999-999999999902', '22222222-2222-2222-2222-222222222202', '88888888-8888-8888-8888-888888888802', 'Nashik Hall A', 40, TRUE, TRUE);

INSERT INTO public.seats (id, branch_id, study_hall_id, seat_number, seat_type, current_status) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', '22222222-2222-2222-2222-222222222201', '99999999-9999-9999-9999-999999999901', 'A-01', 'cabin', 'available'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa02', '22222222-2222-2222-2222-222222222201', '99999999-9999-9999-9999-999999999901', 'A-02', 'power_outlet', 'available'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa03', '22222222-2222-2222-2222-222222222202', '99999999-9999-9999-9999-999999999902', 'N-01', 'regular', 'available');

INSERT INTO public.seat_allocations (branch_id, seat_id, student_id, allocation_type, start_date, end_date, status) VALUES
  ('22222222-2222-2222-2222-222222222201', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', '66666666-6666-6666-6666-666666666601', 'monthly_allocation', '2026-12-01', '2026-12-31', 'active');

-- Attendance check-in (automatically marks seat A-01 as occupied via trigger!)
INSERT INTO public.student_attendance (branch_id, student_id, seat_id, attendance_date, check_in_method, status) VALUES
  ('22222222-2222-2222-2222-222222222201', '66666666-6666-6666-6666-666666666601', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaa01', CURRENT_DATE, 'qr', 'checked_in');

-- 9. Books, Copies & Circulation
INSERT INTO public.categories (id, name) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb01', 'Indian Polity & Governance'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb02', 'Maharashtra History & Geography');

INSERT INTO public.authors (id, name) VALUES
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'M. Laxmikanth'),
  ('cccccccc-cccc-cccc-cccc-cccccccccc02', 'A. B. Savadi');

INSERT INTO public.publishers (id, name) VALUES
  ('dddddddd-dddd-dddd-dddd-dddddddddd01', 'McGraw Hill Education'),
  ('dddddddd-dddd-dddd-dddd-dddddddddd02', 'Nirali Prakashan');

INSERT INTO public.books (id, isbn, title, category_id, author_id, publisher_id, edition, publication_year, language, mrp, rental_price_per_day, sale_price, is_mpsc_recommended) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01', '9789355325372', 'Indian Polity for Civil Services', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb01', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'dddddddd-dddd-dddd-dddd-dddddddddd01', '7th Edition', 2024, 'English', 895.00, 5.00, 750.00, TRUE),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeee02', '9788194123456', 'Maharashtracha Bhugol', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbb02', 'cccccccc-cccc-cccc-cccc-cccccccccc02', 'dddddddd-dddd-dddd-dddd-dddddddddd02', '12th Edition', 2025, 'Marathi', 450.00, 3.00, 380.00, TRUE);

INSERT INTO public.book_copies (id, book_id, branch_id, barcode, rack_location, condition, availability_status) VALUES
  ('ffffffff-ffff-ffff-ffff-ffffffffff01', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01', '22222222-2222-2222-2222-222222222201', 'PUN-POL-001', 'Rack A1', 'new', 'issued'),
  ('ffffffff-ffff-ffff-ffff-ffffffffff02', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01', '22222222-2222-2222-2222-222222222202', 'NSK-POL-001', 'Rack B2', 'good', 'available'),
  ('ffffffff-ffff-ffff-ffff-ffffffffff03', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee02', '22222222-2222-2222-2222-222222222201', 'PUN-GEO-001', 'Rack A2', 'good', 'available');

INSERT INTO public.book_circulations (branch_id, book_copy_id, student_id, circulation_type, due_date, status, issued_by) VALUES
  ('22222222-2222-2222-2222-222222222201', 'ffffffff-ffff-ffff-ffff-ffffffffff01', '66666666-6666-6666-6666-666666666601', 'issue', CURRENT_DATE + 14, 'issued', '11111111-1111-1111-1111-111111111102');

-- 10. Finance (Payments & Ledger)
INSERT INTO public.payments (id, branch_id, student_id, payment_method_id, payment_for, reference_id, amount, payment_mode, status, collected_by)
SELECT '12121212-1212-1212-1212-121212121201', '22222222-2222-2222-2222-222222222201', '66666666-6666-6666-6666-666666666601', pm.id, 'membership', '77777777-7777-7777-7777-777777777701', 1800.00, 'online', 'completed', '11111111-1111-1111-1111-111111111102'
FROM public.payment_methods pm WHERE pm.code = 'upi';

INSERT INTO public.transactions (branch_id, payment_id, transaction_type, amount, description) VALUES
  ('22222222-2222-2222-2222-222222222201', '12121212-1212-1212-1212-121212121201', 'credit', 1800.00, 'MPSC Premium Membership Fee - Aarav Joshi');

-- 11. Lockers & MPSC Mock Tests
INSERT INTO public.lockers (branch_id, study_hall_id, locker_number, size, monthly_fee, status) VALUES
  ('22222222-2222-2222-2222-222222222201', '99999999-9999-9999-9999-999999999901', 'L-101', 'medium', 300.00, 'available');

INSERT INTO public.subjects (id, name, exam_category) VALUES
  ('13131313-1313-1313-1313-131313131301', 'Indian Polity', 'Both');

INSERT INTO public.tests (id, branch_id, subject_id, title, duration_minutes, total_marks, negative_marking, passing_marks, is_published, created_by) VALUES
  ('14141414-1414-1414-1414-141414141401', NULL, '13131313-1313-1313-1313-131313131301', 'MPSC Prelims Polity Mock Test #1', 60, 100.00, 0.25, 40.00, TRUE, '11111111-1111-1111-1111-111111111101');
