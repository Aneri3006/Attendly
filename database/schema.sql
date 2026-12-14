-- Smart Company Student Attendance Management System
-- PostgreSQL / Supabase Compatible Schema

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'student', 'management')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_code VARCHAR(50) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  parent_name VARCHAR(255) NOT NULL,
  parent_email VARCHAR(255) NOT NULL,
  parent_mobile VARCHAR(30) NOT NULL,
  department VARCHAR(120) NOT NULL,
  batch VARCHAR(120) NOT NULL,
  group_number INTEGER,
  serial_number INTEGER,
  assigned_weekdays VARCHAR(120) DEFAULT 'Mon, Tue, Wed, Thu, Fri',
  work_position VARCHAR(120) DEFAULT 'Intern',
  has_vehicle BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_number VARCHAR(60) DEFAULT '',
  duplicate_flag BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_note TEXT DEFAULT '',
  import_source VARCHAR(40) DEFAULT 'Manual',
  profile_photo TEXT DEFAULT '',
  qr_token VARCHAR(120) UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  company_name VARCHAR(200) NOT NULL DEFAULT 'TechNova Solutions Pvt. Ltd.',
  work_start_time VARCHAR(10) NOT NULL DEFAULT '10:30',
  late_cutoff_time VARCHAR(10) NOT NULL DEFAULT '10:50',
  work_end_time VARCHAR(10) NOT NULL DEFAULT '17:00',
  late_penalty_amount NUMERIC(10, 2) NOT NULL DEFAULT 200.00,
  working_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]',
  allowed_ip_ranges TEXT NOT NULL DEFAULT '127.0.0.1/32,::1/128,192.168.0.0/16,10.0.0.0/8,172.16.0.0/12',
  company_wifi_ssid VARCHAR(150) NOT NULL DEFAULT 'Company-Official-WiFi',
  enforce_ssid_match BOOLEAN NOT NULL DEFAULT FALSE,
  vpn_gateway_ip VARCHAR(100) NOT NULL DEFAULT '',
  strict_wifi_check BOOLEAN NOT NULL DEFAULT TRUE,
  office_latitude DOUBLE PRECISION NOT NULL DEFAULT 23.0225,
  office_longitude DOUBLE PRECISION NOT NULL DEFAULT 72.5714,
  office_radius_meters INTEGER NOT NULL DEFAULT 250,
  require_location_check BOOLEAN NOT NULL DEFAULT TRUE,
  location_track_interval_sec INTEGER NOT NULL DEFAULT 60,
  helmet_fine_policy_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  helmet_fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  smtp_host VARCHAR(255) DEFAULT '',
  smtp_port INTEGER DEFAULT 587,
  smtp_user VARCHAR(255) DEFAULT '',
  smtp_from VARCHAR(255) DEFAULT 'Company Attendance Management System <no-reply@company-attendance.local>',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in_time TIMESTAMPTZ,
  check_out_time TIMESTAMPTZ,
  status VARCHAR(30) NOT NULL CHECK (status IN ('Present', 'Absent', 'On Leave')),
  punctuality VARCHAR(20) NOT NULL DEFAULT 'N/A' CHECK (punctuality IN ('On Time', 'Late', 'N/A')),
  wifi_verified BOOLEAN NOT NULL DEFAULT FALSE,
  client_ip VARCHAR(100) DEFAULT '',
  wifi_ssid VARCHAR(150) DEFAULT '',
  location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  checkin_lat DOUBLE PRECISION,
  checkin_lng DOUBLE PRECISION,
  checkin_distance_m DOUBLE PRECISION,
  checkin_accuracy_m DOUBLE PRECISION,
  checkout_lat DOUBLE PRECISION,
  checkout_lng DOUBLE PRECISION,
  checkout_distance_m DOUBLE PRECISION,
  verification_method VARCHAR(30) NOT NULL DEFAULT 'Dashboard',
  marked_by INTEGER REFERENCES users(id),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS penalties (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_id INTEGER UNIQUE NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
  penalty_date DATE NOT NULL,
  check_in_time TIMESTAMPTZ NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 200.00,
  reason VARCHAR(255) NOT NULL DEFAULT 'Late entry after 10:50 AM',
  status VARCHAR(20) NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Paid', 'Unpaid')),
  paid_at TIMESTAMPTZ,
  marked_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  leave_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  admin_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, leave_date)
);

CREATE TABLE IF NOT EXISTS parent_email_logs (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  email_slot VARCHAR(20) NOT NULL CHECK (email_slot IN ('11_00_AM', '03_00_PM')),
  trigger_type VARCHAR(20) NOT NULL CHECK (trigger_type IN ('On Leave', 'Absent')),
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Sent', 'Failed', 'Cancelled')),
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  error_message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, attendance_date, email_slot)
);

CREATE TABLE IF NOT EXISTS location_logs (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy_m DOUBLE PRECISION,
  distance_m DOUBLE PRECISION NOT NULL,
  inside_geofence BOOLEAN NOT NULL DEFAULT FALSE,
  wifi_verified BOOLEAN NOT NULL DEFAULT FALSE,
  client_ip VARCHAR(100) DEFAULT '',
  source VARCHAR(40) NOT NULL DEFAULT 'Tracker',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_vehicles (
  id SERIAL PRIMARY KEY,
  serial_no INTEGER,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  student_name VARCHAR(255) NOT NULL,
  vehicle_number VARCHAR(60) NOT NULL,
  registration_status VARCHAR(30) NOT NULL DEFAULT 'Registered',
  link_status VARCHAR(30) NOT NULL DEFAULT 'Unlinked',
  format_flag BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_vehicle_flag BOOLEAN NOT NULL DEFAULT FALSE,
  flag_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS helmet_verifications (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES student_vehicles(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  entry_date DATE NOT NULL,
  entry_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  helmet_status VARCHAR(30) NOT NULL CHECK (helmet_status IN ('Verified', 'Not Verified', 'Pending')),
  entry_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by INTEGER REFERENCES users(id),
  verified_by_name VARCHAR(255) DEFAULT '',
  verified_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_penalties_student ON penalties(student_id);
CREATE INDEX IF NOT EXISTS idx_penalties_status ON penalties(status);
CREATE INDEX IF NOT EXISTS idx_leave_date ON leave_requests(leave_date);
CREATE INDEX IF NOT EXISTS idx_email_logs_date ON parent_email_logs(attendance_date);
CREATE INDEX IF NOT EXISTS idx_location_logs_student_date ON location_logs(student_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_vehicles_student ON student_vehicles(student_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_number ON student_vehicles(vehicle_number);
CREATE INDEX IF NOT EXISTS idx_helmet_date ON helmet_verifications(entry_date);
CREATE INDEX IF NOT EXISTS idx_helmet_vehicle ON helmet_verifications(vehicle_id);
