import { Router } from 'express';
import { query, recomputeWorkstationStatus, withTransaction } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import {
  findUpcomingSchedule,
  formatTimeRange12,
  getInstitutionalNow,
  isScheduleActiveNow,
  normalizeClockTime,
} from '../utils/time.js';

const router = Router();

function serializeUsageRow(row) {
  const startTime = row.scheduled_start ? normalizeClockTime(row.scheduled_start) : null;
  const endTime = row.scheduled_end ? normalizeClockTime(row.scheduled_end) : null;

  return {
    id: row.id,
    workstationId: row.workstation_id,
    pcCode: row.pc_code,
    roomId: row.room_id,
    roomCode: row.room_code,
    roomName: row.room_name,
    userId: row.user_id,
    studentId: row.student_id || '—',
    studentName: row.student_name,
    studentEmail: row.student_email,
    section: row.student_section || row.schedule_section || '—',
    teacherName: row.teacher_name || '—',
    scheduleId: row.schedule_id || null,
    courseCode: row.course_code || null,
    courseTitle: row.course_title || null,
    scheduledDay: row.scheduled_day || null,
    scheduledTimeRange:
      startTime && endTime ? formatTimeRange12(startTime, endTime) : null,
    checkInAt: row.check_in_at,
    checkOutAt: row.check_out_at,
    status: row.status,
    forceCheckedOutBy: row.force_checked_out_by || null,
    forceCheckedOutByName: row.force_admin_name || null,
    incidentId: row.incident_id || null,
    incidentStatus: row.incident_status || null,
  };
}

const USAGE_SELECT_SQL = `
  SELECT
    us.id,
    us.workstation_id,
    w.pc_code,
    us.room_id,
    r.code AS room_code,
    r.name AS room_name,
    us.user_id,
    u.student_id,
    u.full_name AS student_name,
    u.email AS student_email,
    u.section AS student_section,
    us.schedule_id,
    cs.section AS schedule_section,
    cs.course_code,
    cs.course_title,
    cs.day_of_week AS scheduled_day,
    TO_CHAR(cs.start_time, 'HH24:MI') AS scheduled_start,
    TO_CHAR(cs.end_time, 'HH24:MI') AS scheduled_end,
    tu.full_name AS teacher_name,
    us.check_in_at,
    us.check_out_at,
    us.status,
    us.force_checked_out_by,
    fa.full_name AS force_admin_name,
    inc.id AS incident_id,
    inc.status AS incident_status
  FROM usage_sessions us
  JOIN workstations w ON w.id = us.workstation_id
  JOIN rooms r ON r.id = us.room_id
  JOIN users u ON u.id = us.user_id
  LEFT JOIN class_schedules cs ON cs.id = us.schedule_id
  LEFT JOIN users tu ON tu.id = cs.teacher_id
  LEFT JOIN users fa ON fa.id = us.force_checked_out_by
  LEFT JOIN LATERAL (
    SELECT it.id, it.status
    FROM incident_tickets it
    WHERE it.session_id = us.id
       OR (
         it.session_id IS NULL
         AND it.workstation_id = us.workstation_id
         AND it.reported_by_user_id = us.user_id
         AND it.created_at >= us.check_in_at - INTERVAL '5 minutes'
         AND (us.check_out_at IS NULL OR it.created_at <= us.check_out_at + INTERVAL '10 minutes')
       )
    ORDER BY it.created_at DESC
    LIMIT 1
  ) inc ON TRUE
`;

// POST /api/sessions/checkin — Schedule-gated student PC check-in (TC-09 to TC-12)
router.post('/sessions/checkin', requireAuth, requireRoles('student'), async (req, res) => {
  const workstationKey = String(req.body?.workstationId || req.body?.pcCode || '').trim();
  if (!workstationKey) {
    throw new ApiError(400, 'Workstation identifier is required.');
  }

  const studentSection = String(req.user.section || '').trim();
  if (!studentSection) {
    throw new ApiError(
      403,
      'Your student account has no assigned class section. Contact IT Administration.'
    );
  }

  const nowInfo = getInstitutionalNow();
  const schedulesRes = await query(
    `
    SELECT
      s.id, s.program, s.course_code, s.course_title, s.section, s.room_id,
      r.code AS room_code, r.name AS room_name,
      s.teacher_id, u.full_name AS teacher_name,
      s.day_of_week,
      TO_CHAR(s.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(s.end_time, 'HH24:MI') AS end_time
    FROM class_schedules s
    JOIN rooms r ON r.id = s.room_id
    JOIN users u ON u.id = s.teacher_id
    WHERE LOWER(s.section) = LOWER($1)
    `,
    [studentSection]
  );

  const sectionSchedules = schedulesRes.rows;
  const activeSchedule = sectionSchedules.find((sch) => isScheduleActiveNow(sch, nowInfo));

  // TC-10: Block check-in outside scheduled laboratory hours
  if (!activeSchedule) {
    const upcomingRaw = findUpcomingSchedule(sectionSchedules, nowInfo);
    const upcomingSchedule = upcomingRaw
      ? {
          id: upcomingRaw.id,
          roomId: upcomingRaw.room_id,
          roomName: upcomingRaw.room_name,
          teacherName: upcomingRaw.teacher_name,
          dayOfWeek: upcomingRaw.day_of_week,
          timeRange: formatTimeRange12(upcomingRaw.start_time, upcomingRaw.end_time),
        }
      : null;

    throw new ApiError(
      403,
      'No active laboratory schedule for your class at this time.',
      {
        code: 'NO_ACTIVE_SCHEDULE',
        upcomingSchedule,
      }
    );
  }

  const result = await withTransaction(async (client) => {
    const wsRes = await client.query(
      `
      SELECT w.*, r.name AS room_name, r.is_active AS room_active
      FROM workstations w
      JOIN rooms r ON r.id = w.room_id
      WHERE w.id::text = $1 OR UPPER(w.pc_code) = UPPER($1)
      FOR UPDATE OF w
      `,
      [workstationKey]
    );
    const ws = wsRes.rows[0];
    if (!ws) {
      throw new ApiError(404, `Workstation ${workstationKey} not found.`);
    }

    // TC-09: Student can only check into PCs inside their active scheduled room
    if (ws.room_id !== activeSchedule.room_id) {
      throw new ApiError(
        403,
        `Access restricted. Your active schedule (${activeSchedule.id}) is assigned to ${activeSchedule.room_name}, not ${ws.room_name}.`,
        { code: 'WRONG_SCHEDULE_ROOM', assignedRoomId: activeSchedule.room_id }
      );
    }

    if (!ws.room_active) {
      throw new ApiError(
        403,
        `${ws.room_name} is currently marked offline by IT Administration.`
      );
    }

    const existingUserSession = await client.query(
      `
      SELECT us.id, w.pc_code
      FROM usage_sessions us
      JOIN workstations w ON w.id = us.workstation_id
      WHERE us.user_id = $1 AND us.status = 'IN_LAB'
      `,
      [req.user.id]
    );
    if (existingUserSession.rows[0]) {
      throw new ApiError(
        409,
        `You are already checked into ${existingUserSession.rows[0].pc_code}. Check out first before switching workstations.`
      );
    }

    const freshWs = await recomputeWorkstationStatus(client, ws.id);
    // TC-12: Prevent checking into occupied, pending, maintenance, out_of_order, or unavailable PCs
    if (freshWs.derived_status !== 'available') {
      throw new ApiError(
        409,
        `Workstation ${ws.pc_code} is currently ${freshWs.derived_status
          .replace(/_/g, ' ')
          .toUpperCase()} and cannot be selected.`,
        { code: 'WORKSTATION_UNAVAILABLE', derivedStatus: freshWs.derived_status }
      );
    }

    const insertRes = await client.query(
      `
      INSERT INTO usage_sessions (workstation_id, room_id, user_id, schedule_id, status)
      VALUES ($1, $2, $3, $4, 'IN_LAB')
      RETURNING id
      `,
      [ws.id, ws.room_id, req.user.id, activeSchedule.id]
    );

    const updatedWs = await recomputeWorkstationStatus(client, ws.id);
    const hydrated = await client.query(
      `${USAGE_SELECT_SQL} WHERE us.id = $1`,
      [insertRes.rows[0].id]
    );

    return {
      session: serializeUsageRow(hydrated.rows[0]),
      workstation: updatedWs,
    };
  });

  res.status(201).json(result);
});

// POST /api/sessions/checkout — Student check-out & permanent archiving (TC-13)
router.post('/sessions/checkout', requireAuth, requireRoles('student'), async (req, res) => {
  const result = await withTransaction(async (client) => {
    const activeRes = await client.query(
      `
      SELECT id, workstation_id
      FROM usage_sessions
      WHERE user_id = $1 AND status = 'IN_LAB'
      FOR UPDATE
      `,
      [req.user.id]
    );
    const active = activeRes.rows[0];
    if (!active) {
      throw new ApiError(404, 'You do not have an active laboratory session to check out from.');
    }

    await client.query(
      `
      UPDATE usage_sessions
      SET check_out_at = NOW(),
          status = 'CHECKED_OUT'
      WHERE id = $1
      `,
      [active.id]
    );

    const updatedWs = await recomputeWorkstationStatus(client, active.workstation_id);
    const hydrated = await client.query(`${USAGE_SELECT_SQL} WHERE us.id = $1`, [active.id]);

    return {
      session: serializeUsageRow(hydrated.rows[0]),
      workstation: updatedWs,
    };
  });

  res.json(result);
});

// POST /api/admin/sessions/:id/force-checkout — IT Admin force check-out (TC-13)
router.post(
  '/admin/sessions/:id/force-checkout',
  requireAuth,
  requireRoles('admin'),
  async (req, res) => {
    const targetKey = String(req.params.id || '').trim();

    const result = await withTransaction(async (client) => {
      const activeRes = await client.query(
        `
        SELECT us.id, us.workstation_id
        FROM usage_sessions us
        JOIN workstations w ON w.id = us.workstation_id
        WHERE us.status = 'IN_LAB'
          AND (
            us.id::text = $1
            OR us.workstation_id::text = $1
            OR UPPER(w.pc_code) = UPPER($1)
          )
        FOR UPDATE OF us
        `,
        [targetKey]
      );
      const active = activeRes.rows[0];
      if (!active) {
        throw new ApiError(404, 'No active laboratory session found for force check-out.');
      }

      await client.query(
        `
        UPDATE usage_sessions
        SET check_out_at = NOW(),
            status = 'CHECKED_OUT',
            force_checked_out_by = $2
        WHERE id = $1
        `,
        [active.id, req.user.id]
      );

      const updatedWs = await recomputeWorkstationStatus(client, active.workstation_id);
      const hydrated = await client.query(`${USAGE_SELECT_SQL} WHERE us.id = $1`, [active.id]);

      return {
        session: serializeUsageRow(hydrated.rows[0]),
        workstation: updatedWs,
      };
    });

    res.json(result);
  }
);

// GET /api/usage/me — Strict Student Log Privacy (TC-22)
router.get('/usage/me', requireAuth, async (req, res) => {
  const search = String(req.query.q || '').trim().toLowerCase();
  const params = [req.user.id];
  let searchFilter = '';

  if (search) {
    params.push(`%${search}%`);
    searchFilter = `
      AND (
        LOWER(w.pc_code) LIKE $2
        OR LOWER(r.name) LIKE $2
        OR LOWER(COALESCE(us.schedule_id, '')) LIKE $2
        OR LOWER(COALESCE(inc.id, '')) LIKE $2
      )
    `;
  }

  const { rows } = await query(
    `
    ${USAGE_SELECT_SQL}
    WHERE us.user_id = $1
    ${searchFilter}
    ORDER BY us.check_in_at DESC
    `,
    params
  );

  res.json({
    sessions: rows.map(serializeUsageRow),
  });
});

// GET /api/usage — Audit Logs for Admin (global TC-21) & Teacher/ProgramHead (section-scoped)
router.get(
  '/usage',
  requireAuth,
  requireRoles('admin', 'teacher', 'programHead'),
  async (req, res) => {
    const search = String(req.query.q || '').trim().toLowerCase();
    const conditions = [];
    const params = [];

    if (req.user.role === 'teacher') {
      params.push(req.user.id);
      params.push(req.user.assignedSections || []);
      conditions.push(`(cs.teacher_id = $1 OR u.section = ANY($2::text[]))`);
    } else if (req.user.role === 'programHead') {
      params.push(req.user.id);
      params.push(req.user.assignedSections || []);
      params.push(req.user.program || '');
      conditions.push(
        `(cs.teacher_id = $1 OR u.section = ANY($2::text[]) OR u.program = $3 OR cs.program = $3)`
      );
    }

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(`(
        LOWER(COALESCE(u.student_id, '')) LIKE $${idx}
        OR LOWER(u.full_name) LIKE $${idx}
        OR LOWER(w.pc_code) LIKE $${idx}
        OR LOWER(r.name) LIKE $${idx}
        OR LOWER(COALESCE(u.section, '')) LIKE $${idx}
        OR LOWER(COALESCE(us.schedule_id, '')) LIKE $${idx}
        OR LOWER(COALESCE(inc.id, '')) LIKE $${idx}
      )`);
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `
      ${USAGE_SELECT_SQL}
      ${whereSql}
      ORDER BY
        CASE WHEN us.status = 'IN_LAB' THEN 0 ELSE 1 END,
        us.check_in_at DESC
      LIMIT 300
      `,
      params
    );

    res.json({
      sessions: rows.map(serializeUsageRow),
    });
  }
);

export default router;
