-- ============================================================================
-- CSPC A.C.C.E.S.S. Idempotent Seed Data (`database/seed.sql`)
-- Seeds D1 Users, D3 9 CCS Labs + 72 PCs, D2 Class Schedules, D5 Sessions, D4 Tickets
-- ============================================================================

-- 1. Seed Institutional Users (`D1 | Users`)
INSERT INTO users (email, full_name, student_id, role, program, section, assigned_sections)
VALUES
  ('arivera@my.cspc.edu.ph', 'Alex Rivera', NULL, 'admin', NULL, NULL, '{}'),
  ('proghead.bsit@my.cspc.edu.ph', 'Dr. Maria Santos', NULL, 'programHead', 'BSIT', 'BSIT 3B', ARRAY['BSIT 3B']),
  ('delacruz@my.cspc.edu.ph', 'Ma''am Dela Cruz', NULL, 'teacher', 'BSIT', NULL, ARRAY['BSIT 3A', 'BSCS 3A']),
  ('judelacruz@my.cspc.edu.ph', 'Juan Dela Cruz', '2024-00125', 'student', 'BSIT', 'BSIT 3A', '{}'),
  ('gonzales@my.cspc.edu.ph', 'Sir Gonzales', NULL, 'teacher', 'BSIS', NULL, ARRAY['BSIS 2D']),
  ('tan@my.cspc.edu.ph', 'Ma''am Tan', NULL, 'teacher', 'BSIT', NULL, ARRAY['BSIT 2A', 'BSIS 3A']),
  ('ramirez@my.cspc.edu.ph', 'Sir Ramirez', NULL, 'teacher', 'BLIS', NULL, ARRAY['BLIS 2A', 'BSCS 2A']),
  ('msantos.stud@my.cspc.edu.ph', 'Miguel Santos', '2024-00188', 'student', 'BSIT', 'BSIT 3B', '{}'),
  ('areyes@my.cspc.edu.ph', 'Andrea Reyes', '2024-00204', 'student', 'BSIT', 'BSIT 3A', '{}'),
  ('kbautista@my.cspc.edu.ph', 'Kyle Bautista', '2024-00319', 'student', 'BSCS', 'BSCS 3A', '{}')
ON CONFLICT (email) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  student_id = EXCLUDED.student_id,
  role = EXCLUDED.role,
  program = EXCLUDED.program,
  section = EXCLUDED.section,
  assigned_sections = EXCLUDED.assigned_sections;

-- 2. Seed All 9 CCS Laboratories (`D3 | Rooms`)
INSERT INTO rooms (id, code, name, specialty, building, capacity, is_active, sort_order)
VALUES
  ('itlab1',  'ITLAB 1',  'ITLAB 1 — Programming Lab',                'Programming Lab',                'CCS Building 1F', 8, TRUE, 1),
  ('itlab2',  'ITLAB 2',  'ITLAB 2 — Networking Lab',                 'Networking Lab',                 'CCS Building 1F', 8, TRUE, 2),
  ('naslab',  'NAS LAB',  'NAS LAB — Multimedia & Graphics',          'Multimedia & Graphics',          'CCS Building 2F', 8, TRUE, 3),
  ('maclab',  'MAC LAB',  'MAC LAB — Hardware & IoT',                 'Hardware & IoT',                 'CCS Building 2F', 8, TRUE, 4),
  ('cslab',   'CS Lab',   'CS Lab — Computer Science Lab',            'Computer Science Lab',           'CCS Building 2F', 8, TRUE, 5),
  ('riselab', 'Rise Lab', 'Rise Lab — Research & Innovation Lab',     'Research & Innovation Lab',      'CCS Building 3F', 8, TRUE, 6),
  ('lislab',  'LIS Lab',  'LIS Lab — Library & Information Science',  'Library & Information Science',  'CCS Building 3F', 8, TRUE, 7),
  ('aircode', 'Aircode',  'Aircode — Software Development Lab',       'Software Development Lab',       'CCS Building 3F', 8, TRUE, 8),
  ('openlab', 'Open Lab', 'Open Lab — General Access Lab',            'General Access Lab',             'CCS Annex 1F',    8, TRUE, 9)
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  specialty = EXCLUDED.specialty,
  building = EXCLUDED.building,
  capacity = EXCLUDED.capacity,
  sort_order = EXCLUDED.sort_order;

-- 3. Seed 72 Workstations (8 PCs per Room: PC-01 to PC-72) (`D3 | Workstations`)
INSERT INTO workstations (pc_code, room_id, cpu, ram, os, manual_unavailable, derived_status)
SELECT
  'PC-' || LPAD(gs.n::text, 2, '0') AS pc_code,
  CASE ((gs.n - 1) / 8)
    WHEN 0 THEN 'itlab1'
    WHEN 1 THEN 'itlab2'
    WHEN 2 THEN 'naslab'
    WHEN 3 THEN 'maclab'
    WHEN 4 THEN 'cslab'
    WHEN 5 THEN 'riselab'
    WHEN 6 THEN 'lislab'
    WHEN 7 THEN 'aircode'
    ELSE 'openlab'
  END AS room_id,
  CASE (gs.n % 3)
    WHEN 0 THEN 'Intel Core i7-12700'
    WHEN 1 THEN 'Intel Core i5-12400'
    ELSE 'AMD Ryzen 5 5600'
  END AS cpu,
  CASE WHEN (gs.n % 2) = 0 THEN '16GB RAM' ELSE '8GB RAM' END AS ram,
  CASE WHEN ((gs.n - 1) / 8) = 3 THEN 'macOS Sonoma / Win 11 Dual' ELSE 'Windows 11 Pro' END AS os,
  CASE WHEN gs.n IN (32, 64) THEN TRUE ELSE FALSE END AS manual_unavailable,
  CASE WHEN gs.n IN (32, 64) THEN 'unavailable' ELSE 'available' END AS derived_status
FROM generate_series(1, 72) AS gs(n)
ON CONFLICT (pc_code) DO NOTHING;

-- 4. Seed Class Schedules (`D2 | Class Schedule`)
INSERT INTO class_schedules (
  id, program, course_code, course_title, section, room_id, teacher_id, day_of_week, start_time, end_time, created_by
)
VALUES
  (
    'SCH-001', 'BSIT', 'IT 311', 'Systems Integration & Architecture', 'BSIT 3A', 'naslab',
    (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
    'Sunday', '07:00', '12:00',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph')
  ),
  (
    'SCH-002', 'BSIS', 'IS 221', 'Enterprise Architecture & Cloud Systems', 'BSIS 2D', 'maclab',
    (SELECT id FROM users WHERE email = 'gonzales@my.cspc.edu.ph'),
    'Monday', '16:00', '19:00',
    (SELECT id FROM users WHERE email = 'arivera@my.cspc.edu.ph')
  ),
  (
    'SCH-003', 'BSIT', 'IT 312', 'Advanced Web & Database Systems', 'BSIT 3A', 'itlab1',
    (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
    'Saturday', '18:00', '23:59',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph')
  ),
  (
    'SCH-004', 'BSCS', 'CS 311', 'Operating Systems & Algorithms', 'BSCS 3A', 'itlab1',
    (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
    'Tuesday', '08:00', '12:00',
    (SELECT id FROM users WHERE email = 'arivera@my.cspc.edu.ph')
  ),
  (
    'SCH-005', 'BSIT', 'IT 213', 'Data Structures & Algorithms Lab', 'BSIT 2A', 'itlab2',
    (SELECT id FROM users WHERE email = 'tan@my.cspc.edu.ph'),
    'Thursday', '13:00', '16:00',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph')
  ),
  (
    'SCH-006', 'BLIS', 'LIS 204', 'Digital Cataloging & Indexing Lab', 'BLIS 2A', 'lislab',
    (SELECT id FROM users WHERE email = 'ramirez@my.cspc.edu.ph'),
    'Friday', '09:00', '12:00',
    (SELECT id FROM users WHERE email = 'arivera@my.cspc.edu.ph')
  ),
  (
    'SCH-007', 'BSIT', 'IT 321', 'Web Application Development', 'BSIT 3B', 'itlab1',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph'),
    'Wednesday', '08:00', '11:00',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph')
  ),
  (
    'SCH-008', 'BSCS', 'CS 324', 'Software Engineering Studio', 'BSCS 3A', 'aircode',
    (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
    'Thursday', '08:00', '11:00',
    (SELECT id FROM users WHERE email = 'arivera@my.cspc.edu.ph')
  ),
  (
    'SCH-009', 'BSIT', 'IT 399', 'Capstone Research & Prototyping', 'BSIT 3B', 'riselab',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph'),
    'Friday', '13:00', '16:00',
    (SELECT id FROM users WHERE email = 'proghead.bsit@my.cspc.edu.ph')
  )
ON CONFLICT (id) DO UPDATE SET
  program = EXCLUDED.program,
  course_code = EXCLUDED.course_code,
  course_title = EXCLUDED.course_title,
  section = EXCLUDED.section,
  room_id = EXCLUDED.room_id,
  teacher_id = EXCLUDED.teacher_id,
  day_of_week = EXCLUDED.day_of_week,
  start_time = EXCLUDED.start_time,
  end_time = EXCLUDED.end_time;

-- 5. Seed Historical & Active Usage Sessions (`D5 | Usage Sessions`)
-- Preserve Juan Dela Cruz's demo history record on PC-15 (itlab2, SCH-001, 2026-10-09 14:05–15:00)
INSERT INTO usage_sessions (
  workstation_id, room_id, user_id, schedule_id, check_in_at, check_out_at, status
)
SELECT
  (SELECT id FROM workstations WHERE pc_code = 'PC-15'),
  'itlab2',
  (SELECT id FROM users WHERE email = 'judelacruz@my.cspc.edu.ph'),
  'SCH-001',
  TIMESTAMPTZ '2026-10-09 14:05:00+08',
  TIMESTAMPTZ '2026-10-09 15:00:00+08',
  'CHECKED_OUT'
WHERE NOT EXISTS (
  SELECT 1 FROM usage_sessions us
  JOIN workstations w ON w.id = us.workstation_id
  JOIN users u ON u.id = us.user_id
  WHERE w.pc_code = 'PC-15'
    AND u.email = 'judelacruz@my.cspc.edu.ph'
    AND us.check_in_at = TIMESTAMPTZ '2026-10-09 14:05:00+08'
);

-- Historical session on PC-17 (naslab) for Andrea Reyes (BSIT 3A)
INSERT INTO usage_sessions (
  workstation_id, room_id, user_id, schedule_id, check_in_at, check_out_at, status
)
SELECT
  (SELECT id FROM workstations WHERE pc_code = 'PC-17'),
  'naslab',
  (SELECT id FROM users WHERE email = 'areyes@my.cspc.edu.ph'),
  'SCH-001',
  TIMESTAMPTZ '2026-10-11 08:10:00+08',
  TIMESTAMPTZ '2026-10-11 11:45:00+08',
  'CHECKED_OUT'
WHERE NOT EXISTS (
  SELECT 1 FROM usage_sessions us
  JOIN workstations w ON w.id = us.workstation_id
  JOIN users u ON u.id = us.user_id
  WHERE w.pc_code = 'PC-17'
    AND u.email = 'areyes@my.cspc.edu.ph'
    AND us.check_in_at = TIMESTAMPTZ '2026-10-11 08:10:00+08'
);

-- Active live session on PC-02 (itlab1) for Miguel Santos (BSIT 3B)
INSERT INTO usage_sessions (
  workstation_id, room_id, user_id, schedule_id, check_in_at, check_out_at, status
)
SELECT
  (SELECT id FROM workstations WHERE pc_code = 'PC-02'),
  'itlab1',
  (SELECT id FROM users WHERE email = 'msantos.stud@my.cspc.edu.ph'),
  'SCH-007',
  NOW() - INTERVAL '35 minutes',
  NULL,
  'IN_LAB'
WHERE NOT EXISTS (
  SELECT 1 FROM usage_sessions us
  JOIN workstations w ON w.id = us.workstation_id
  WHERE w.pc_code = 'PC-02' AND us.status = 'IN_LAB'
);

-- Active live session on PC-33 (cslab) for Kyle Bautista (BSCS 3A)
INSERT INTO usage_sessions (
  workstation_id, room_id, user_id, schedule_id, check_in_at, check_out_at, status
)
SELECT
  (SELECT id FROM workstations WHERE pc_code = 'PC-33'),
  'cslab',
  (SELECT id FROM users WHERE email = 'kbautista@my.cspc.edu.ph'),
  'SCH-004',
  NOW() - INTERVAL '22 minutes',
  NULL,
  'IN_LAB'
WHERE NOT EXISTS (
  SELECT 1 FROM usage_sessions us
  JOIN workstations w ON w.id = us.workstation_id
  WHERE w.pc_code = 'PC-33' AND us.status = 'IN_LAB'
);

-- 6. Seed Incident Tickets (`D4 | Incident Ticket`)
-- INC-10: Linked to Juan Dela Cruz's demo session on PC-15 (itlab2)
INSERT INTO incident_tickets (
  id, workstation_id, room_id, reported_by_user_id, schedule_id, session_id,
  remark, status, admin_note, resolution_note, created_at, updated_at
)
VALUES (
  'INC-10',
  (SELECT id FROM workstations WHERE pc_code = 'PC-15'),
  'itlab2',
  (SELECT id FROM users WHERE email = 'judelacruz@my.cspc.edu.ph'),
  'SCH-001',
  (SELECT us.id FROM usage_sessions us
   JOIN workstations w ON w.id = us.workstation_id
   JOIN users u ON u.id = us.user_id
   WHERE w.pc_code = 'PC-15' AND u.email = 'judelacruz@my.cspc.edu.ph'
   ORDER BY us.id ASC LIMIT 1),
  'Mouse is missing from the station.',
  'PENDING',
  '',
  '',
  TIMESTAMPTZ '2026-10-09 15:00:00+08',
  TIMESTAMPTZ '2026-10-09 15:00:00+08'
)
ON CONFLICT (id) DO NOTHING;

-- INC-11: Under Maintenance ticket on PC-17 (naslab)
INSERT INTO incident_tickets (
  id, workstation_id, room_id, reported_by_user_id, schedule_id, session_id,
  remark, status, admin_note, resolution_note, created_at, updated_at
)
VALUES (
  'INC-11',
  (SELECT id FROM workstations WHERE pc_code = 'PC-17'),
  'naslab',
  (SELECT id FROM users WHERE email = 'areyes@my.cspc.edu.ph'),
  'SCH-001',
  (SELECT us.id FROM usage_sessions us
   JOIN workstations w ON w.id = us.workstation_id
   JOIN users u ON u.id = us.user_id
   WHERE w.pc_code = 'PC-17' AND u.email = 'areyes@my.cspc.edu.ph'
   ORDER BY us.id ASC LIMIT 1),
  'Monitor display flickering intermittently; HDMI cable worn.',
  'UNDER_MAINTENANCE',
  'Technician inspecting HDMI port and replacing display cable.',
  '',
  TIMESTAMPTZ '2026-10-11 11:40:00+08',
  TIMESTAMPTZ '2026-10-11 13:15:00+08'
)
ON CONFLICT (id) DO NOTHING;

-- INC-09: Historical resolved ticket on PC-05 (itlab1)
INSERT INTO incident_tickets (
  id, workstation_id, room_id, reported_by_user_id, schedule_id, session_id,
  remark, status, admin_note, resolution_note, resolved_by, created_at, updated_at
)
VALUES (
  'INC-09',
  (SELECT id FROM workstations WHERE pc_code = 'PC-05'),
  'itlab1',
  (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
  'SCH-003',
  NULL,
  'Keyboard spacebar unresponsive during programming lab.',
  'RESOLVED',
  'Verified faulty mechanical switch.',
  'Replaced USB keyboard with new spare unit and tested all keys.',
  (SELECT id FROM users WHERE email = 'arivera@my.cspc.edu.ph'),
  TIMESTAMPTZ '2026-10-05 10:20:00+08',
  TIMESTAMPTZ '2026-10-05 14:00:00+08'
)
ON CONFLICT (id) DO NOTHING;

-- INC-12: Confirmed Out-of-Order workstation on PC-08 (itlab1)
INSERT INTO incident_tickets (
  id, workstation_id, room_id, reported_by_user_id, schedule_id, session_id,
  remark, status, admin_note, resolution_note, created_at, updated_at
)
VALUES (
  'INC-12',
  (SELECT id FROM workstations WHERE pc_code = 'PC-08'),
  'itlab1',
  (SELECT id FROM users WHERE email = 'delacruz@my.cspc.edu.ph'),
  'SCH-003',
  NULL,
  'Power supply unit failed; workstation does not power on.',
  'OUT_OF_ORDER',
  'Confirmed dead PSU; marked Out of Order pending hardware replacement.',
  '',
  TIMESTAMPTZ '2026-10-12 09:15:00+08',
  TIMESTAMPTZ '2026-10-12 10:00:00+08'
)
ON CONFLICT (id) DO NOTHING;

-- 7. Synchronize `workstations.derived_status` across all 72 PCs
UPDATE workstations w
SET derived_status = CASE
  WHEN w.manual_out_of_order THEN 'out_of_order'
  WHEN w.manual_unavailable THEN 'unavailable'
  WHEN EXISTS (
    SELECT 1 FROM incident_tickets it
    WHERE it.workstation_id = w.id AND it.status = 'OUT_OF_ORDER'
  ) THEN 'out_of_order'
  WHEN EXISTS (
    SELECT 1 FROM incident_tickets it
    WHERE it.workstation_id = w.id AND it.status = 'UNDER_MAINTENANCE'
  ) THEN 'maintenance'
  WHEN EXISTS (
    SELECT 1 FROM incident_tickets it
    WHERE it.workstation_id = w.id AND it.status IN ('PENDING', 'VERIFIED')
  ) THEN 'pending'
  WHEN EXISTS (
    SELECT 1 FROM usage_sessions us
    WHERE us.workstation_id = w.id AND us.status = 'IN_LAB'
  ) THEN 'occupied'
  ELSE 'available'
END,
updated_at = NOW();
