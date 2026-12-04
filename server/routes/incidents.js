import { Router } from 'express';
import { query, recomputeWorkstationStatus, withTransaction } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import {
  formatTimeRange12,
  getInstitutionalNow,
  isScheduleActiveNow,
  normalizeClockTime,
} from '../utils/time.js';

const router = Router();
const VALID_STATUSES = [
  'PENDING',
  'VERIFIED',
  'UNDER_MAINTENANCE',
  'OUT_OF_ORDER',
  'RESOLVED',
  'DISMISSED',
];

function serializeIncidentRow(row) {
  const startTime = row.scheduled_start ? normalizeClockTime(row.scheduled_start) : null;
  const endTime = row.scheduled_end ? normalizeClockTime(row.scheduled_end) : null;

  return {
    id: row.id,
    workstationId: row.workstation_id,
    pcCode: row.pc_code,
    roomId: row.room_id,
    roomCode: row.room_code,
    roomName: row.room_name,
    reportedByUserId: row.reported_by_user_id,
    reporterName: row.reporter_name,
    reporterEmail: row.reporter_email,
    reporterRole: row.reporter_role,
    studentId: row.reporter_student_id || '—',
    section: row.reporter_section || row.schedule_section || '—',
    teacherName: row.teacher_name || (row.reporter_role !== 'student' ? row.reporter_name : '—'),
    scheduleId: row.schedule_id || null,
    scheduledDay: row.scheduled_day || null,
    scheduledTimeRange:
      startTime && endTime ? formatTimeRange12(startTime, endTime) : null,
    sessionId: row.session_id || null,
    remark: row.remark,
    status: row.status,
    adminNote: row.admin_note || '',
    resolutionNote: row.resolution_note || '',
    resolvedBy: row.resolved_by || null,
    resolvedByName: row.resolver_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const INCIDENT_SELECT_SQL = `
  SELECT
    it.id,
    it.workstation_id,
    w.pc_code,
    it.room_id,
    r.code AS room_code,
    r.name AS room_name,
    it.reported_by_user_id,
    ru.full_name AS reporter_name,
    ru.email AS reporter_email,
    ru.role AS reporter_role,
    ru.student_id AS reporter_student_id,
    ru.section AS reporter_section,
    it.schedule_id,
    cs.section AS schedule_section,
    cs.day_of_week AS scheduled_day,
    TO_CHAR(cs.start_time, 'HH24:MI') AS scheduled_start,
    TO_CHAR(cs.end_time, 'HH24:MI') AS scheduled_end,
    tu.full_name AS teacher_name,
    it.session_id,
    it.remark,
    it.status,
    it.admin_note,
    it.resolution_note,
    it.resolved_by,
    resu.full_name AS resolver_name,
    it.created_at,
    it.updated_at
  FROM incident_tickets it
  JOIN workstations w ON w.id = it.workstation_id
  JOIN rooms r ON r.id = it.room_id
  JOIN users ru ON ru.id = it.reported_by_user_id
  LEFT JOIN class_schedules cs ON cs.id = it.schedule_id
  LEFT JOIN users tu ON tu.id = cs.teacher_id
  LEFT JOIN users resu ON resu.id = it.resolved_by
`;

// GET /api/incidents — Role-filtered incident queue (TC-20, TC-21)
router.get('/incidents', requireAuth, async (req, res) => {
  const search = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || 'all').trim().toUpperCase();
  const conditions = [];
  const params = [];

  if (req.user.role === 'student') {
    params.push(req.user.id);
    conditions.push(`it.reported_by_user_id = $1`);
  } else if (req.user.role === 'teacher') {
    params.push(req.user.id);
    params.push(req.user.assignedSections || []);
    conditions.push(
      `(it.reported_by_user_id = $1 OR cs.teacher_id = $1 OR ru.section = ANY($2::text[]) OR cs.section = ANY($2::text[]))`
    );
  } else if (req.user.role === 'programHead') {
    params.push(req.user.id);
    params.push(req.user.assignedSections || []);
    params.push(req.user.program || '');
    conditions.push(
      `(it.reported_by_user_id = $1 OR cs.teacher_id = $1 OR ru.section = ANY($2::text[]) OR ru.program = $3 OR cs.program = $3)`
    );
  }

  if (statusFilter !== 'ALL' && VALID_STATUSES.includes(statusFilter)) {
    params.push(statusFilter);
    conditions.push(`it.status = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(`(
      LOWER(it.id) LIKE $${idx}
      OR LOWER(w.pc_code) LIKE $${idx}
      OR LOWER(r.name) LIKE $${idx}
      OR LOWER(ru.full_name) LIKE $${idx}
      OR LOWER(COALESCE(ru.student_id, '')) LIKE $${idx}
      OR LOWER(COALESCE(ru.section, '')) LIKE $${idx}
      OR LOWER(it.remark) LIKE $${idx}
      OR LOWER(COALESCE(it.admin_note, '')) LIKE $${idx}
    )`);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `
    ${INCIDENT_SELECT_SQL}
    ${whereSql}
    ORDER BY it.created_at DESC, it.id DESC
    LIMIT 300
    `,
    params
  );

  res.json({
    incidents: rows.map(serializeIncidentRow),
  });
});

// POST /api/incidents — Student & Teacher/ProgramHead Direct PC Incident Reporting (TC-17, TC-18)
router.post(
  '/incidents',
  requireAuth,
  requireRoles('student', 'teacher', 'programHead', 'admin'),
  async (req, res) => {
    const workstationKey = String(req.body?.workstationId || req.body?.pcCode || '').trim();
    const remark = String(req.body?.remark || '').trim();

    if (!workstationKey) {
      throw new ApiError(400, 'Please select a workstation to report.', {
        fieldErrors: { workstationId: 'Workstation is required.' },
      });
    }
    if (remark.length < 4) {
      throw new ApiError(400, 'Please describe the hardware or software issue (at least 4 characters).', {
        fieldErrors: { remark: 'Describe the problem noticed on this workstation.' },
      });
    }

    const nowInfo = getInstitutionalNow();

    const result = await withTransaction(async (client) => {
      const wsRes = await client.query(
        `
        SELECT w.*, r.name AS room_name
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

      // TC-18: Duplicate Prevention — block opening a second ticket on a PC with an open ticket
      const openTicketRes = await client.query(
        `
        SELECT id, status, remark
        FROM incident_tickets
        WHERE workstation_id = $1
          AND status IN ('PENDING', 'VERIFIED', 'UNDER_MAINTENANCE', 'OUT_OF_ORDER')
        LIMIT 1
        `,
        [ws.id]
      );
      const existingOpen = openTicketRes.rows[0];
      if (existingOpen) {
        throw new ApiError(
          409,
          `Already reported — pending IT review (Ticket ${existingOpen.id}).`,
          {
            code: 'DUPLICATE_OPEN_TICKET',
            activeTicketId: existingOpen.id,
            activeStatus: existingOpen.status,
          }
        );
      }

      if (ws.manual_out_of_order) {
        throw new ApiError(
          409,
          `${ws.pc_code} is already marked Out of Order by IT Administration and locked pending hardware repair.`,
          {
            code: 'ALREADY_OUT_OF_ORDER',
          }
        );
      }

      let linkedSessionId = null;
      let linkedScheduleId = null;

      if (req.user.role === 'student') {
        const activeSessRes = await client.query(
          `
          SELECT id, workstation_id, room_id, schedule_id
          FROM usage_sessions
          WHERE user_id = $1 AND status = 'IN_LAB'
          LIMIT 1
          `,
          [req.user.id]
        );
        const mySess = activeSessRes.rows[0];

        if (mySess && mySess.workstation_id === ws.id) {
          linkedSessionId = mySess.id;
          linkedScheduleId = mySess.schedule_id;
        } else {
          const schRes = await client.query(
            `
            SELECT id, room_id, day_of_week,
                   TO_CHAR(start_time, 'HH24:MI') AS start_time,
                   TO_CHAR(end_time, 'HH24:MI') AS end_time
            FROM class_schedules
            WHERE LOWER(section) = LOWER($1)
            `,
            [req.user.section || '']
          );
          const activeSch = schRes.rows.find((s) => isScheduleActiveNow(s, nowInfo));
          if (!activeSch && !mySess) {
            throw new ApiError(
              403,
              'Students can only file incident tickets during an active laboratory session or scheduled lab period.'
            );
          }
          if (activeSch && activeSch.room_id !== ws.room_id) {
            throw new ApiError(
              403,
              'Students can only report workstations inside their scheduled laboratory room.'
            );
          }
          linkedScheduleId = activeSch ? activeSch.id : mySess?.schedule_id || null;
        }
      } else if (req.user.role === 'teacher' || req.user.role === 'programHead') {
        const teacherSchRes = await client.query(
          `
          SELECT id, day_of_week,
                 TO_CHAR(start_time, 'HH24:MI') AS start_time,
                 TO_CHAR(end_time, 'HH24:MI') AS end_time
          FROM class_schedules
          WHERE teacher_id = $1 AND room_id = $2
          `,
          [req.user.id, ws.room_id]
        );
        const activeTeacherSch =
          teacherSchRes.rows.find((s) => isScheduleActiveNow(s, nowInfo)) ||
          teacherSchRes.rows[0] ||
          null;
        linkedScheduleId = activeTeacherSch ? activeTeacherSch.id : null;
      }

      const maxIdRes = await client.query(
        `SELECT COALESCE(MAX(SUBSTRING(id FROM '^INC-([0-9]+)$')::int), 9) AS max_num FROM incident_tickets`
      );
      const nextNum = Math.max(10, Number(maxIdRes.rows[0]?.max_num || 9) + 1);
      const newTicketId = `INC-${String(nextNum).padStart(2, '0')}`;

      await client.query(
        `
        INSERT INTO incident_tickets (
          id, workstation_id, room_id, reported_by_user_id, schedule_id, session_id, remark, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING')
        `,
        [
          newTicketId,
          ws.id,
          ws.room_id,
          req.user.id,
          linkedScheduleId,
          linkedSessionId,
          remark,
        ]
      );

      // TC-17: Immediately transitions station to Pending / Reported (amber) and locks check-ins
      const updatedWs = await recomputeWorkstationStatus(client, ws.id);
      const hydrated = await client.query(`${INCIDENT_SELECT_SQL} WHERE it.id = $1`, [newTicketId]);

      return {
        incident: serializeIncidentRow(hydrated.rows[0]),
        workstation: updatedWs,
      };
    });

    res.status(201).json(result);
  }
);

// PATCH /api/admin/incidents/:id — IT Admin Repair Lifecycle (TC-19)
router.patch(
  '/admin/incidents/:id',
  requireAuth,
  requireRoles('admin'),
  async (req, res) => {
    const ticketId = String(req.params.id || '').trim().toUpperCase();
    const nextStatus = String(req.body?.status || '').trim().toUpperCase();
    const adminNote =
      req.body?.adminNote !== undefined ? String(req.body.adminNote).trim() : undefined;
    const resolutionNote =
      req.body?.resolutionNote !== undefined ? String(req.body.resolutionNote).trim() : undefined;

    if (!VALID_STATUSES.includes(nextStatus)) {
      throw new ApiError(400, `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}.`);
    }

    if (nextStatus === 'RESOLVED' && (!resolutionNote || resolutionNote.length < 4)) {
      throw new ApiError(400, 'Describe the repair resolution before returning the PC to service.', {
        fieldErrors: { resolutionNote: 'Resolution summary is required to mark RESOLVED.' },
      });
    }

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM incident_tickets WHERE UPPER(id) = $1 FOR UPDATE`,
        [ticketId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new ApiError(404, `Incident ticket ${ticketId} not found.`);
      }

      const finalAdminNote = adminNote !== undefined ? adminNote : existing.admin_note;
      const finalResolution =
        resolutionNote !== undefined ? resolutionNote : existing.resolution_note;
      const resolvedBy =
        nextStatus === 'RESOLVED' || nextStatus === 'DISMISSED' ? req.user.id : null;

      await client.query(
        `
        UPDATE incident_tickets
        SET status = $1,
            admin_note = $2,
            resolution_note = $3,
            resolved_by = $4,
            updated_at = NOW()
        WHERE id = $5
        `,
        [nextStatus, finalAdminNote, finalResolution, resolvedBy, existing.id]
      );

      // TC-19: Recomputes station status (UNDER_MAINTENANCE -> maintenance, OUT_OF_ORDER -> out_of_order, RESOLVED/DISMISSED -> available)
      const updatedWs = await recomputeWorkstationStatus(client, existing.workstation_id);
      const hydrated = await client.query(`${INCIDENT_SELECT_SQL} WHERE it.id = $1`, [existing.id]);

      return {
        incident: serializeIncidentRow(hydrated.rows[0]),
        workstation: updatedWs,
      };
    });

    res.json(result);
  }
);

export default router;
