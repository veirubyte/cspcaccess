import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import {
  findUpcomingSchedule,
  formatTimeRange12,
  getInstitutionalNow,
  isScheduleActiveNow,
  normalizeClockTime,
} from '../utils/time.js';

const router = Router();

// GET /api/state — Fast batched snapshot for 1.5s live polling (TC-14, TC-15 / DEF-02)
router.get('/state', requireAuth, async (req, res) => {
  const nowInfo = getInstitutionalNow();
  const isStudent = req.user.role === 'student';

  const [roomsRes, workstationsRes, openTicketsCountRes, schedulesRes] = await Promise.all([
    query(
      `
      SELECT id, code, name, specialty, building, capacity, is_active, sort_order
      FROM rooms
      ORDER BY sort_order ASC, id ASC
      `
    ),
    query(
      `
      SELECT
        w.id,
        w.pc_code,
        w.room_id,
        w.cpu,
        w.ram,
        w.os,
        w.manual_unavailable,
        w.manual_out_of_order,
        w.derived_status,
        us.id AS session_id,
        us.user_id AS session_user_id,
        u.student_id AS session_student_id,
        u.full_name AS session_student_name,
        u.section AS session_section,
        us.schedule_id AS session_schedule_id,
        us.check_in_at AS session_check_in_at,
        cs.day_of_week AS session_scheduled_day,
        TO_CHAR(cs.start_time, 'HH24:MI') AS session_scheduled_start,
        TO_CHAR(cs.end_time, 'HH24:MI') AS session_scheduled_end,
        tu.full_name AS session_teacher_name,
        ot.id AS open_ticket_id,
        ot.status AS open_ticket_status,
        ot.remark AS open_ticket_remark
      FROM workstations w
      LEFT JOIN usage_sessions us
        ON us.workstation_id = w.id AND us.status = 'IN_LAB'
      LEFT JOIN users u
        ON u.id = us.user_id
      LEFT JOIN class_schedules cs
        ON cs.id = us.schedule_id
      LEFT JOIN users tu
        ON tu.id = cs.teacher_id
      LEFT JOIN incident_tickets ot
        ON ot.workstation_id = w.id
       AND ot.status IN ('PENDING', 'VERIFIED', 'UNDER_MAINTENANCE', 'OUT_OF_ORDER')
      ORDER BY w.id ASC
      `
    ),
    query(
      `
      SELECT COUNT(*)::int AS cnt
      FROM incident_tickets
      WHERE status IN ('PENDING', 'VERIFIED', 'UNDER_MAINTENANCE', 'OUT_OF_ORDER')
      `
    ),
    query(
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
      ORDER BY
        ARRAY_POSITION(ARRAY['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']::varchar[], s.day_of_week),
        s.start_time ASC
      `
    ),
  ]);

  const roomStatsMap = new Map();
  for (const r of roomsRes.rows) {
    roomStatsMap.set(r.id, {
      id: r.id,
      code: r.code,
      name: r.name,
      specialty: r.specialty,
      building: r.building,
      capacity: r.capacity,
      isActive: r.is_active,
      sortOrder: r.sort_order,
      counts: {
        total: 0,
        available: 0,
        occupied: 0,
        pending: 0,
        maintenance: 0,
        out_of_order: 0,
        unavailable: 0,
      },
    });
  }

  const summary = {
    total: 0,
    available: 0,
    occupied: 0,
    pending: 0,
    maintenance: 0,
    out_of_order: 0,
    unavailable: 0,
    activeStudents: 0,
    openIncidents: openTicketsCountRes.rows[0]?.cnt || 0,
  };

  const checkedInStudents = [];
  let myActiveSession = null;

  const workstations = workstationsRes.rows.map((w) => {
    const status = w.derived_status;
    summary.total += 1;
    if (summary[status] !== undefined) summary[status] += 1;

    const rStat = roomStatsMap.get(w.room_id);
    if (rStat) {
      rStat.counts.total += 1;
      if (rStat.counts[status] !== undefined) rStat.counts[status] += 1;
    }

    const hasSession = Boolean(w.session_id);
    if (hasSession) summary.activeStudents += 1;

    const isOwnSession = hasSession && w.session_user_id === req.user.id;
    const sessionStart = w.session_scheduled_start
      ? normalizeClockTime(w.session_scheduled_start)
      : null;
    const sessionEnd = w.session_scheduled_end
      ? normalizeClockTime(w.session_scheduled_end)
      : null;

    let sessionPayload = null;
    if (hasSession) {
      if (!isStudent || isOwnSession) {
        sessionPayload = {
          id: w.session_id,
          userId: w.session_user_id,
          studentId: w.session_student_id || '—',
          studentName: w.session_student_name,
          section: w.session_section || '—',
          teacherName: w.session_teacher_name || '—',
          scheduleId: w.session_schedule_id || null,
          scheduledDay: w.session_scheduled_day || null,
          scheduledTimeRange:
            sessionStart && sessionEnd ? formatTimeRange12(sessionStart, sessionEnd) : null,
          checkInAt: w.session_check_in_at,
        };
      } else {
        // Student privacy (TC-22): never expose other students' identities
        sessionPayload = {
          id: w.session_id,
          occupied: true,
        };
      }

      if (isOwnSession) {
        myActiveSession = {
          ...sessionPayload,
          workstationId: w.id,
          pcCode: w.pc_code,
          roomId: w.room_id,
          roomName: rStat?.name || w.room_id,
          roomCode: rStat?.code || w.room_id,
          derivedStatus: status,
          activeTicketId: w.open_ticket_id || null,
        };
      }

      if (!isStudent) {
        checkedInStudents.push({
          sessionId: w.session_id,
          userId: w.session_user_id,
          studentId: w.session_student_id || '—',
          studentName: w.session_student_name,
          section: w.session_section || '—',
          teacherName: w.session_teacher_name || '—',
          workstationId: w.id,
          pcCode: w.pc_code,
          roomId: w.room_id,
          roomCode: rStat?.code || w.room_id,
          roomName: rStat?.name || w.room_id,
          scheduleId: w.session_schedule_id || null,
          checkInAt: w.session_check_in_at,
        });
      }
    }

    return {
      id: w.id,
      pcCode: w.pc_code,
      roomId: w.room_id,
      roomCode: rStat?.code || w.room_id,
      roomName: rStat?.name || w.room_id,
      cpu: w.cpu,
      ram: w.ram,
      os: w.os,
      manualUnavailable: w.manual_unavailable,
      manualOutOfOrder: w.manual_out_of_order,
      derivedStatus: status,
      session: sessionPayload,
      activeTicketId: w.open_ticket_id || null,
      activeTicketStatus: w.open_ticket_status || null,
      activeTicketRemark: !isStudent || isOwnSession ? w.open_ticket_remark || null : null,
    };
  });

  // Compute role-specific schedule context
  let studentContext = null;
  let teacherContext = null;

  if (isStudent) {
    const mySchedules = schedulesRes.rows.filter(
      (s) => s.section.toLowerCase() === String(req.user.section || '').toLowerCase()
    );
    const activeRaw = mySchedules.find((s) => isScheduleActiveNow(s, nowInfo));
    const upcomingRaw = !activeRaw ? findUpcomingSchedule(mySchedules, nowInfo) : null;

    const mapSch = (s) =>
      s
        ? {
            id: s.id,
            program: s.program,
            courseCode: s.course_code,
            courseTitle: s.course_title,
            subject: `${s.course_code}: ${s.course_title}`,
            section: s.section,
            roomId: s.room_id,
            roomCode: s.room_code,
            roomName: s.room_name,
            teacherId: s.teacher_id,
            teacherName: s.teacher_name,
            dayOfWeek: s.day_of_week,
            startTime: normalizeClockTime(s.start_time),
            endTime: normalizeClockTime(s.end_time),
            timeRange: formatTimeRange12(s.start_time, s.end_time),
          }
        : null;

    studentContext = {
      activeSchedule: mapSch(activeRaw),
      upcomingSchedule: mapSch(upcomingRaw),
      activeSession: myActiveSession,
    };
  } else if (req.user.role === 'teacher' || req.user.role === 'programHead') {
    const mySchedules = schedulesRes.rows.filter((s) => Number(s.teacher_id) === req.user.id);
    const activeRaw = mySchedules.find((s) => isScheduleActiveNow(s, nowInfo));
    const upcomingRaw = !activeRaw ? findUpcomingSchedule(mySchedules, nowInfo) : null;

    const mapSch = (s) =>
      s
        ? {
            id: s.id,
            program: s.program,
            courseCode: s.course_code,
            courseTitle: s.course_title,
            subject: `${s.course_code}: ${s.course_title}`,
            section: s.section,
            roomId: s.room_id,
            roomCode: s.room_code,
            roomName: s.room_name,
            dayOfWeek: s.day_of_week,
            startTime: normalizeClockTime(s.start_time),
            endTime: normalizeClockTime(s.end_time),
            timeRange: formatTimeRange12(s.start_time, s.end_time),
          }
        : null;

    const dynamicSections = Array.from(
      new Set([
        ...(req.user.assignedSections || []),
        ...mySchedules.map((s) => s.section),
      ])
    );

    teacherContext = {
      activeSchedule: mapSch(activeRaw),
      upcomingSchedule: mapSch(upcomingRaw),
      assignedScheduleCount: mySchedules.length,
      monitoredSections: dynamicSections,
    };
  }

  let visibleCheckedInStudents = checkedInStudents;
  if (req.user.role === 'teacher' || req.user.role === 'programHead') {
    const allowedSections = new Set(
      (teacherContext?.monitoredSections || []).map((s) => s.toLowerCase())
    );
    visibleCheckedInStudents = checkedInStudents.filter(
      (st) =>
        allowedSections.has(String(st.section || '').toLowerCase()) ||
        (req.user.role === 'programHead' &&
          String(st.section || '')
            .toUpperCase()
            .startsWith(`${req.user.program} `))
    );
  }

  res.json({
    serverTime: nowInfo,
    summary,
    rooms: Array.from(roomStatsMap.values()),
    workstations,
    checkedInStudents: isStudent ? [] : visibleCheckedInStudents,
    studentContext,
    teacherContext,
  });
});

// GET /api/workstations/:id/detail — Detailed modal view for Admin & Teacher/ProgramHead
router.get('/workstations/:id/detail', requireAuth, async (req, res) => {
  if (req.user.role === 'student') {
    throw new ApiError(403, 'Detailed station audit history is restricted to faculty and IT administrators.');
  }

  const targetKey = String(req.params.id || '').trim();
  const wsRes = await query(
    `
    SELECT w.*, r.code AS room_code, r.name AS room_name
    FROM workstations w
    JOIN rooms r ON r.id = w.room_id
    WHERE w.id::text = $1 OR UPPER(w.pc_code) = UPPER($1)
    `,
    [targetKey]
  );
  const ws = wsRes.rows[0];
  if (!ws) {
    throw new ApiError(404, `Workstation ${targetKey} not found.`);
  }

  const [incidentsRes, historyRes] = await Promise.all([
    query(
      `
      SELECT
        it.id, it.remark, it.status, it.admin_note, it.resolution_note, it.created_at,
        u.full_name AS reporter_name, u.section AS reporter_section, u.role AS reporter_role
      FROM incident_tickets it
      JOIN users u ON u.id = it.reported_by_user_id
      WHERE it.workstation_id = $1
      ORDER BY it.created_at DESC
      LIMIT 6
      `,
      [ws.id]
    ),
    query(
      `
      SELECT
        us.id, us.schedule_id, us.check_in_at, us.check_out_at, us.status,
        u.student_id, u.full_name AS student_name, u.section,
        tu.full_name AS teacher_name
      FROM usage_sessions us
      JOIN users u ON u.id = us.user_id
      LEFT JOIN class_schedules cs ON cs.id = us.schedule_id
      LEFT JOIN users tu ON tu.id = cs.teacher_id
      WHERE us.workstation_id = $1
      ORDER BY us.check_in_at DESC
      LIMIT 6
      `,
      [ws.id]
    ),
  ]);

  res.json({
    workstation: {
      id: ws.id,
      pcCode: ws.pc_code,
      roomId: ws.room_id,
      roomCode: ws.room_code,
      roomName: ws.room_name,
      cpu: ws.cpu,
      ram: ws.ram,
      os: ws.os,
      manualUnavailable: ws.manual_unavailable,
      manualOutOfOrder: ws.manual_out_of_order,
      derivedStatus: ws.derived_status,
    },
    incidents: incidentsRes.rows.map((i) => ({
      id: i.id,
      remark: i.remark,
      status: i.status,
      adminNote: i.admin_note || '',
      resolutionNote: i.resolution_note || '',
      reporterName: i.reporter_name,
      reporterSection: i.reporter_section || i.reporter_role,
      createdAt: i.created_at,
    })),
    history: historyRes.rows.map((h) => ({
      id: h.id,
      studentId: h.student_id || '—',
      studentName: h.student_name,
      section: h.section || '—',
      teacherName: h.teacher_name || '—',
      scheduleId: h.schedule_id || null,
      checkInAt: h.check_in_at,
      checkOutAt: h.check_out_at,
      status: h.status,
    })),
  });
});

export default router;
