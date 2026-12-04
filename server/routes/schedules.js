import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import {
  DAYS_OF_WEEK,
  formatTimeRange12,
  getInstitutionalNow,
  isScheduleActiveNow,
  isValidClockTime,
  normalizeClockTime,
  timeToMinutes,
} from '../utils/time.js';

const router = Router();
const VALID_PROGRAMS = ['BSIT', 'BSIS', 'BLIS', 'BSCS'];

function extractProgramFromSection(section) {
  const prefix = String(section || '')
    .trim()
    .split(/\s+/)[0]
    .toUpperCase();
  return VALID_PROGRAMS.includes(prefix) ? prefix : '';
}

function serializeSchedule(row, user, nowInfo) {
  const startTime = normalizeClockTime(row.start_time);
  const endTime = normalizeClockTime(row.end_time);
  const normalized = {
    id: row.id,
    program: row.program,
    courseCode: row.course_code,
    courseTitle: row.course_title,
    subject: `${row.course_code}: ${row.course_title}`,
    section: row.section,
    roomId: row.room_id,
    roomCode: row.room_code,
    roomName: row.room_name,
    teacherId: row.teacher_id,
    teacherName: row.teacher_name,
    teacherEmail: row.teacher_email,
    dayOfWeek: row.day_of_week,
    startTime,
    endTime,
    timeRange: formatTimeRange12(startTime, endTime),
    isActiveNow: isScheduleActiveNow(
      { day_of_week: row.day_of_week, start_time: startTime, end_time: endTime },
      nowInfo
    ),
    canManage:
      user?.role === 'programHead' && user?.program === row.program,
  };
  return normalized;
}

async function validateAndCheckConflicts(client, payload, user, excludeId = null) {
  const assignedProgram = user.program;
  if (!assignedProgram || !VALID_PROGRAMS.includes(assignedProgram)) {
    throw new ApiError(
      403,
      'Your Program Head profile does not have an assigned degree program.'
    );
  }

  const courseCode = String(payload.courseCode || '').trim();
  const courseTitle = String(payload.courseTitle || '').trim();
  const section = String(payload.section || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
  const roomId = String(payload.roomId || '').trim();
  const teacherId = Number(payload.teacherId);
  const dayOfWeek = String(payload.dayOfWeek || '').trim();
  const startTime = normalizeClockTime(payload.startTime);
  const endTime = normalizeClockTime(payload.endTime);

  const fieldErrors = {};

  if (!courseCode) fieldErrors.courseCode = 'Subject / course code is required.';
  if (!courseTitle) fieldErrors.courseTitle = 'Course title is required.';

  const sectionProgram = extractProgramFromSection(section);
  if (!section || !/^(BSIT|BSIS|BLIS|BSCS)\s+[A-Z0-9]+$/i.test(section)) {
    fieldErrors.section = 'Enter a valid class/section (e.g., BSIT 3A).';
  } else if (sectionProgram !== assignedProgram) {
    fieldErrors.section = `As ${assignedProgram} Program Head, section must belong to ${assignedProgram}.`;
  }

  if (!roomId) {
    fieldErrors.roomId = 'Laboratory room is required.';
  } else {
    const roomCheck = await client.query('SELECT id, name FROM rooms WHERE id = $1', [roomId]);
    if (!roomCheck.rows[0]) {
      fieldErrors.roomId = 'Selected laboratory room does not exist.';
    }
  }

  if (!Number.isInteger(teacherId) || teacherId <= 0) {
    fieldErrors.teacherId = 'Assigned instructor is required.';
  } else {
    const teacherCheck = await client.query(
      `SELECT id, full_name FROM users WHERE id = $1 AND role IN ('teacher', 'programHead')`,
      [teacherId]
    );
    if (!teacherCheck.rows[0]) {
      fieldErrors.teacherId = 'Selected instructor is invalid.';
    }
  }

  if (!DAYS_OF_WEEK.includes(dayOfWeek)) {
    fieldErrors.dayOfWeek = 'Scheduled day is required.';
  }

  const startValid = isValidClockTime(startTime);
  const endValid = isValidClockTime(endTime);
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);

  if (!startValid) {
    fieldErrors.startTime = 'Valid start time is required.';
  }
  if (!endValid) {
    fieldErrors.endTime = 'Valid end time is required.';
  } else if (startValid && endMin === startMin) {
    // TC-08 / DEF-03: Explicitly reject identical start and end times
    fieldErrors.endTime =
      'Start time and end time cannot be identical. End time must be strictly later than start time.';
  } else if (startValid && endMin < startMin) {
    fieldErrors.endTime = 'End time must be strictly later than start time.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0];
    throw new ApiError(400, firstMsg, { fieldErrors });
  }

  // TC-06 & TC-07 (DEF-01): Strict inequality allows back-to-back schedules (e.g. 08:00–12:00 then 12:00–15:00)
  const conflictRes = await client.query(
    `
    SELECT
      s.id,
      s.program,
      s.course_code,
      s.course_title,
      s.section,
      s.room_id,
      r.name AS room_name,
      s.teacher_id,
      u.full_name AS teacher_name,
      s.day_of_week,
      TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(s.end_time, 'HH24:MI') AS end_time
    FROM class_schedules s
    JOIN rooms r ON r.id = s.room_id
    JOIN users u ON u.id = s.teacher_id
    WHERE s.day_of_week = $1
      AND ($2::varchar IS NULL OR s.id <> $2)
      AND ($3::time < s.end_time AND $4::time > s.start_time)
      AND (
        s.room_id = $5
        OR s.teacher_id = $6
        OR LOWER(s.section) = LOWER($7)
      )
    ORDER BY s.start_time ASC
    `,
    [dayOfWeek, excludeId, startTime, endTime, roomId, teacherId, section]
  );

  if (conflictRes.rows.length > 0) {
    const conflicts = conflictRes.rows.map((row) => {
      const reasons = [];
      if (row.room_id === roomId) reasons.push('Room');
      if (Number(row.teacher_id) === teacherId) reasons.push('Instructor');
      if (row.section.toLowerCase() === section.toLowerCase()) reasons.push('Section');
      return {
        scheduleId: row.id,
        reasons,
        section: row.section,
        roomId: row.room_id,
        roomName: row.room_name,
        teacherName: row.teacher_name,
        dayOfWeek: row.day_of_week,
        startTime: row.start_time,
        endTime: row.end_time,
        timeRange: formatTimeRange12(row.start_time, row.end_time),
      };
    });

    const summary = conflicts
      .map(
        (c) =>
          `${c.reasons.join('/')} conflict with ${c.scheduleId}: ${c.roomName} is booked for ${c.section} (${c.teacherName}) on ${c.dayOfWeek}, ${c.timeRange}`
      )
      .join('; ');

    throw new ApiError(409, `Schedule conflict detected — ${summary}.`, {
      code: 'SCHEDULE_CONFLICT',
      conflicts,
    });
  }

  return {
    program: assignedProgram,
    courseCode,
    courseTitle,
    section,
    roomId,
    teacherId,
    dayOfWeek,
    startTime,
    endTime,
  };
}

router.get('/', requireAuth, async (req, res) => {
  const nowInfo = getInstitutionalNow();
  const isStudent = req.user.role === 'student';

  const params = [];
  let whereClause = '';
  if (isStudent) {
    params.push(req.user.section || '');
    whereClause = 'WHERE LOWER(s.section) = LOWER($1)';
  }

  const [schedulesRes, teachersRes] = await Promise.all([
    query(
      `
      SELECT
        s.id,
        s.program,
        s.course_code,
        s.course_title,
        s.section,
        s.room_id,
        r.code AS room_code,
        r.name AS room_name,
        s.teacher_id,
        u.full_name AS teacher_name,
        u.email AS teacher_email,
        s.day_of_week,
        TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
        TO_CHAR(s.end_time, 'HH24:MI') AS end_time,
        s.created_at
      FROM class_schedules s
      JOIN rooms r ON r.id = s.room_id
      JOIN users u ON u.id = s.teacher_id
      ${whereClause}
      ORDER BY
        ARRAY_POSITION(ARRAY['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']::varchar[], s.day_of_week),
        s.start_time ASC,
        s.id ASC
      `,
      params
    ),
    query(
      `
      SELECT id, full_name, email, role, program, assigned_sections
      FROM users
      WHERE role IN ('teacher', 'programHead')
      ORDER BY full_name ASC
      `
    ),
  ]);

  res.json({
    serverTime: nowInfo,
    schedules: schedulesRes.rows.map((row) => serializeSchedule(row, req.user, nowInfo)),
    instructors: teachersRes.rows.map((t) => ({
      id: t.id,
      fullName: t.full_name,
      email: t.email,
      role: t.role,
      program: t.program,
      assignedSections: t.assigned_sections || [],
    })),
  });
});

router.post('/', requireAuth, requireRoles('programHead'), async (req, res) => {
  const nowInfo = getInstitutionalNow();
  const created = await withTransaction(async (client) => {
    const clean = await validateAndCheckConflicts(client, req.body || {}, req.user, null);

    const maxIdRes = await client.query(
      `SELECT COALESCE(MAX(SUBSTRING(id FROM '^SCH-([0-9]+)$')::int), 0) AS max_num FROM class_schedules`
    );
    const nextNum = Number(maxIdRes.rows[0]?.max_num || 0) + 1;
    const newId = `SCH-${String(nextNum).padStart(3, '0')}`;

    await client.query(
      `
      INSERT INTO class_schedules (
        id, program, course_code, course_title, section, room_id, teacher_id, day_of_week, start_time, end_time, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::time, $10::time, $11)
      `,
      [
        newId,
        clean.program,
        clean.courseCode,
        clean.courseTitle,
        clean.section,
        clean.roomId,
        clean.teacherId,
        clean.dayOfWeek,
        clean.startTime,
        clean.endTime,
        req.user.id,
      ]
    );

    const hydrated = await client.query(
      `
      SELECT
        s.id, s.program, s.course_code, s.course_title, s.section, s.room_id,
        r.code AS room_code, r.name AS room_name,
        s.teacher_id, u.full_name AS teacher_name, u.email AS teacher_email,
        s.day_of_week,
        TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
        TO_CHAR(s.end_time, 'HH24:MI') AS end_time
      FROM class_schedules s
      JOIN rooms r ON r.id = s.room_id
      JOIN users u ON u.id = s.teacher_id
      WHERE s.id = $1
      `,
      [newId]
    );
    return hydrated.rows[0];
  });

  res.status(201).json({
    schedule: serializeSchedule(created, req.user, nowInfo),
  });
});

router.put('/:id', requireAuth, requireRoles('programHead'), async (req, res) => {
  const scheduleId = String(req.params.id || '').trim();
  const nowInfo = getInstitutionalNow();

  const updated = await withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT id, program FROM class_schedules WHERE id = $1 FOR UPDATE',
      [scheduleId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new ApiError(404, `Schedule ${scheduleId} not found.`);
    }
    if (existing.program !== req.user.program) {
      throw new ApiError(
        403,
        `Access restricted. You can only modify schedules within the ${req.user.program} program.`
      );
    }

    const clean = await validateAndCheckConflicts(client, req.body || {}, req.user, scheduleId);

    await client.query(
      `
      UPDATE class_schedules
      SET course_code = $1,
          course_title = $2,
          section = $3,
          room_id = $4,
          teacher_id = $5,
          day_of_week = $6,
          start_time = $7::time,
          end_time = $8::time
      WHERE id = $9
      `,
      [
        clean.courseCode,
        clean.courseTitle,
        clean.section,
        clean.roomId,
        clean.teacherId,
        clean.dayOfWeek,
        clean.startTime,
        clean.endTime,
        scheduleId,
      ]
    );

    const hydrated = await client.query(
      `
      SELECT
        s.id, s.program, s.course_code, s.course_title, s.section, s.room_id,
        r.code AS room_code, r.name AS room_name,
        s.teacher_id, u.full_name AS teacher_name, u.email AS teacher_email,
        s.day_of_week,
        TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
        TO_CHAR(s.end_time, 'HH24:MI') AS end_time
      FROM class_schedules s
      JOIN rooms r ON r.id = s.room_id
      JOIN users u ON u.id = s.teacher_id
      WHERE s.id = $1
      `,
      [scheduleId]
    );
    return hydrated.rows[0];
  });

  res.json({
    schedule: serializeSchedule(updated, req.user, nowInfo),
  });
});

router.delete('/:id', requireAuth, requireRoles('programHead'), async (req, res) => {
  const scheduleId = String(req.params.id || '').trim();

  await withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT id, program FROM class_schedules WHERE id = $1 FOR UPDATE',
      [scheduleId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new ApiError(404, `Schedule ${scheduleId} not found.`);
    }
    if (existing.program !== req.user.program) {
      throw new ApiError(
        403,
        `Access restricted. You can only delete schedules within the ${req.user.program} program.`
      );
    }

    await client.query('DELETE FROM class_schedules WHERE id = $1', [scheduleId]);
  });

  res.json({ deletedId: scheduleId });
});

export default router;
