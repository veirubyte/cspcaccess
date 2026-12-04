-- ============================================================================
-- CSPC A.C.C.E.S.S. (Automated Computer Center, Equipment, Schedule, & Support System)
-- PostgreSQL Schema — Aligned with DFD Level 1 Data Stores (D1 through D5)
-- Compatible with Supabase, Neon, and standard PostgreSQL 14+
-- ============================================================================

-- ----------------------------------------------------------------------------
-- D1 | Users (`users`)
-- Institutional @my.cspc.edu.ph accounts & role-based access control metadata
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  student_id VARCHAR(32) UNIQUE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'programHead', 'teacher', 'student')),
  program VARCHAR(10) CHECK (program IS NULL OR program IN ('BSIT', 'BSIS', 'BLIS', 'BSCS')),
  section VARCHAR(32),
  assigned_sections TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_users_cspc_domain CHECK (LOWER(email) LIKE '%@my.cspc.edu.ph')
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_section ON users(section);
CREATE INDEX IF NOT EXISTS idx_users_program ON users(program);

-- ----------------------------------------------------------------------------
-- D3 | Room & Workstation (`rooms` and `workstations`)
-- All 9 CCS Computer Laboratories and 72 Workstation Units (PC-01 to PC-72)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(24) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  specialty VARCHAR(120) NOT NULL,
  building VARCHAR(80) NOT NULL DEFAULT 'CCS Laboratory Complex',
  capacity INTEGER NOT NULL DEFAULT 8 CHECK (capacity > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workstations (
  id SERIAL PRIMARY KEY,
  pc_code VARCHAR(16) NOT NULL UNIQUE,
  room_id VARCHAR(24) NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  cpu VARCHAR(80) NOT NULL DEFAULT 'Intel Core i5-12400',
  ram VARCHAR(32) NOT NULL DEFAULT '16GB RAM',
  os VARCHAR(64) NOT NULL DEFAULT 'Windows 11 Pro',
  manual_unavailable BOOLEAN NOT NULL DEFAULT FALSE,
  manual_out_of_order BOOLEAN NOT NULL DEFAULT FALSE,
  derived_status VARCHAR(20) NOT NULL DEFAULT 'available'
    CHECK (derived_status IN ('available', 'occupied', 'pending', 'maintenance', 'out_of_order', 'unavailable')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workstations_room_id ON workstations(room_id);
CREATE INDEX IF NOT EXISTS idx_workstations_derived_status ON workstations(derived_status);

-- ----------------------------------------------------------------------------
-- D2 | Class Schedule (`class_schedules`)
-- Master schedule allocations managed by Program Heads per degree program
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS class_schedules (
  id VARCHAR(20) PRIMARY KEY,
  program VARCHAR(10) NOT NULL CHECK (program IN ('BSIT', 'BSIS', 'BLIS', 'BSCS')),
  course_code VARCHAR(32) NOT NULL,
  course_title VARCHAR(160) NOT NULL,
  section VARCHAR(32) NOT NULL,
  room_id VARCHAR(24) NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
  teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  day_of_week VARCHAR(16) NOT NULL
    CHECK (day_of_week IN ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedule_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_schedules_room_day_time
  ON class_schedules(room_id, day_of_week, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_schedules_teacher_day
  ON class_schedules(teacher_id, day_of_week, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_schedules_section_day
  ON class_schedules(section, day_of_week, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_schedules_program
  ON class_schedules(program);

-- ----------------------------------------------------------------------------
-- D5 | Usage Sessions (`usage_sessions`)
-- Permanent check-in / check-out audit trail for equipment accountability
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usage_sessions (
  id SERIAL PRIMARY KEY,
  workstation_id INTEGER NOT NULL REFERENCES workstations(id) ON DELETE CASCADE,
  room_id VARCHAR(24) NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  schedule_id VARCHAR(20) REFERENCES class_schedules(id) ON DELETE SET NULL,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'IN_LAB' CHECK (status IN ('IN_LAB', 'CHECKED_OUT')),
  force_checked_out_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_session_checkout_order CHECK (check_out_at IS NULL OR check_out_at >= check_in_at)
);

-- Prevent concurrent check-ins on the same workstation (TC-12) or by the same student
CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_one_active_per_pc
  ON usage_sessions(workstation_id) WHERE status = 'IN_LAB';
CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_one_active_per_user
  ON usage_sessions(user_id) WHERE status = 'IN_LAB';
CREATE INDEX IF NOT EXISTS idx_usage_user_checkin
  ON usage_sessions(user_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_room_checkin
  ON usage_sessions(room_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_schedule
  ON usage_sessions(schedule_id);

-- ----------------------------------------------------------------------------
-- D4 | Incident Ticket (`incident_tickets`)
-- Direct PC hardware/software incident reports & technician repair lifecycle
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS incident_tickets (
  id VARCHAR(20) PRIMARY KEY,
  workstation_id INTEGER NOT NULL REFERENCES workstations(id) ON DELETE CASCADE,
  room_id VARCHAR(24) NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  reported_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  schedule_id VARCHAR(20) REFERENCES class_schedules(id) ON DELETE SET NULL,
  session_id INTEGER REFERENCES usage_sessions(id) ON DELETE SET NULL,
  remark TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'VERIFIED', 'UNDER_MAINTENANCE', 'OUT_OF_ORDER', 'RESOLVED', 'DISMISSED')),
  admin_note TEXT NOT NULL DEFAULT '',
  resolution_note TEXT NOT NULL DEFAULT '',
  resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate open tickets on the same workstation (TC-18)
CREATE UNIQUE INDEX IF NOT EXISTS idx_incident_one_open_per_pc
  ON incident_tickets(workstation_id)
  WHERE status IN ('PENDING', 'VERIFIED', 'UNDER_MAINTENANCE', 'OUT_OF_ORDER');
CREATE INDEX IF NOT EXISTS idx_incidents_status_created
  ON incident_tickets(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_reporter
  ON incident_tickets(reported_by_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_room
  ON incident_tickets(room_id, created_at DESC);
