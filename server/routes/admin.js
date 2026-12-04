import { Router } from 'express';
import { query, recomputeWorkstationStatus, withTransaction } from '../db.js';
import {
  DOMAIN_DENIED_MESSAGE,
  isAllowedCspcEmail,
  requireAuth,
  requireRoles,
  serializeUser,
} from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

const router = Router();
const VALID_ROLES = ['admin', 'programHead', 'teacher', 'student'];
const VALID_PROGRAMS = ['BSIT', 'BSIS', 'BLIS', 'BSCS'];

router.use(requireAuth, requireRoles('admin'));

// PATCH /api/admin/workstations/:id/availability — Set Available / Out of Order / Unavailable (TC-16, FDD 1.2)
router.patch('/workstations/:id/availability', async (req, res) => {
  const targetKey = String(req.params.id || '').trim();
  const statusOverride =
    typeof req.body?.statusOverride === 'string'
      ? req.body.statusOverride.trim().toLowerCase()
      : null;
  const explicitUnavailable =
    typeof req.body?.manualUnavailable === 'boolean'
      ? req.body.manualUnavailable
      : null;
  const explicitOutOfOrder =
    typeof req.body?.manualOutOfOrder === 'boolean'
      ? req.body.manualOutOfOrder
      : null;

  if (
    statusOverride !== null &&
    !['available', 'unavailable', 'out_of_order'].includes(statusOverride)
  ) {
    throw new ApiError(
      400,
      'Invalid statusOverride. Allowed values: available, out_of_order, unavailable.'
    );
  }

  const updated = await withTransaction(async (client) => {
    const wsRes = await client.query(
      `
      SELECT id, pc_code, room_id, manual_unavailable, manual_out_of_order
      FROM workstations
      WHERE id::text = $1 OR UPPER(pc_code) = UPPER($1)
      FOR UPDATE
      `,
      [targetKey]
    );
    const ws = wsRes.rows[0];
    if (!ws) {
      throw new ApiError(404, `Workstation ${targetKey} not found.`);
    }

    const activeSessRes = await client.query(
      `SELECT id FROM usage_sessions WHERE workstation_id = $1 AND status = 'IN_LAB' LIMIT 1`,
      [ws.id]
    );

    let nextManualUnavailable = ws.manual_unavailable;
    let nextManualOutOfOrder = ws.manual_out_of_order;

    if (statusOverride !== null) {
      nextManualUnavailable = statusOverride === 'unavailable';
      nextManualOutOfOrder = statusOverride === 'out_of_order';
    } else if (explicitOutOfOrder !== null || explicitUnavailable !== null) {
      if (explicitOutOfOrder !== null) {
        nextManualOutOfOrder = explicitOutOfOrder;
        if (explicitOutOfOrder) nextManualUnavailable = false;
      }
      if (explicitUnavailable !== null) {
        nextManualUnavailable = explicitUnavailable;
        if (explicitUnavailable) nextManualOutOfOrder = false;
      }
    } else {
      nextManualUnavailable = !ws.manual_unavailable;
      if (nextManualUnavailable) nextManualOutOfOrder = false;
    }

    if ((nextManualUnavailable || nextManualOutOfOrder) && activeSessRes.rows[0]) {
      throw new ApiError(
        409,
        `Cannot mark ${ws.pc_code} ${
          nextManualOutOfOrder ? 'out of order' : 'unavailable'
        } while a student is checked in. Force check-out the student first.`
      );
    }

    await client.query(
      `
      UPDATE workstations
      SET manual_unavailable = $1,
          manual_out_of_order = $2,
          updated_at = NOW()
      WHERE id = $3
      `,
      [nextManualUnavailable, nextManualOutOfOrder, ws.id]
    );

    return recomputeWorkstationStatus(client, ws.id);
  });

  res.json({ workstation: updated });
});

// PUT /api/admin/rooms/:id — Configure Laboratory Room metadata (FDD 1.2)
router.put('/rooms/:id', async (req, res) => {
  const roomId = String(req.params.id || '').trim();
  const name = String(req.body?.name || '').trim();
  const specialty = String(req.body?.specialty || '').trim();
  const building = String(req.body?.building || '').trim();
  const isActive =
    typeof req.body?.isActive === 'boolean' ? req.body.isActive : true;

  if (!name || !specialty || !building) {
    throw new ApiError(400, 'Room name, specialty, and building are required.');
  }

  const { rows } = await query(
    `
    UPDATE rooms
    SET name = $1,
        specialty = $2,
        building = $3,
        is_active = $4
    WHERE id = $5
    RETURNING id, code, name, specialty, building, capacity, is_active, sort_order
    `,
    [name, specialty, building, isActive, roomId]
  );

  if (!rows[0]) {
    throw new ApiError(404, `Laboratory room ${roomId} not found.`);
  }

  res.json({
    room: {
      id: rows[0].id,
      code: rows[0].code,
      name: rows[0].name,
      specialty: rows[0].specialty,
      building: rows[0].building,
      capacity: rows[0].capacity,
      isActive: rows[0].is_active,
      sortOrder: rows[0].sort_order,
    },
  });
});

// GET /api/admin/users — List institutional users (FDD 1.3)
router.get('/users', async (req, res) => {
  const search = String(req.query.q || '').trim().toLowerCase();
  const roleFilter = String(req.query.role || 'all').trim();
  const conditions = [];
  const params = [];

  if (roleFilter !== 'all' && VALID_ROLES.includes(roleFilter)) {
    params.push(roleFilter);
    conditions.push(`role = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(`(
      LOWER(email) LIKE $${idx}
      OR LOWER(full_name) LIKE $${idx}
      OR LOWER(COALESCE(student_id, '')) LIKE $${idx}
      OR LOWER(COALESCE(section, '')) LIKE $${idx}
    )`);
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `
    SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
    FROM users
    ${whereSql}
    ORDER BY
      CASE role
        WHEN 'admin' THEN 1
        WHEN 'programHead' THEN 2
        WHEN 'teacher' THEN 3
        WHEN 'student' THEN 4
        ELSE 5
      END,
      full_name ASC
    `,
    params
  );

  res.json({
    users: rows.map(serializeUser),
  });
});

function parseUserPayload(body, isCreate = false) {
  const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : undefined;
  const fullName = body.fullName !== undefined ? String(body.fullName).trim() : undefined;
  const role = body.role !== undefined ? String(body.role).trim() : undefined;
  const rawProgram =
    body.program !== undefined && body.program !== null && String(body.program).trim() !== ''
      ? String(body.program).trim().toUpperCase()
      : null;
  const rawSection =
    body.section !== undefined && body.section !== null && String(body.section).trim() !== ''
      ? String(body.section).trim().replace(/\s+/g, ' ').toUpperCase()
      : null;
  const rawStudentId =
    body.studentId !== undefined && body.studentId !== null && String(body.studentId).trim() !== ''
      ? String(body.studentId).trim()
      : null;

  let assignedSections = [];
  if (Array.isArray(body.assignedSections)) {
    assignedSections = body.assignedSections
      .map((s) => String(s).trim().replace(/\s+/g, ' ').toUpperCase())
      .filter(Boolean);
  } else if (typeof body.assignedSections === 'string') {
    assignedSections = body.assignedSections
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' ').toUpperCase())
      .filter(Boolean);
  }

  if (isCreate || email !== undefined) {
    if (!email || !isAllowedCspcEmail(email)) {
      throw new ApiError(400, DOMAIN_DENIED_MESSAGE);
    }
  }

  if (isCreate || fullName !== undefined) {
    if (!fullName || fullName.length < 2) {
      throw new ApiError(400, 'Full name is required.');
    }
  }

  if (!VALID_ROLES.includes(role)) {
    throw new ApiError(400, `Role must be one of: ${VALID_ROLES.join(', ')}.`);
  }

  if (rawProgram && !VALID_PROGRAMS.includes(rawProgram)) {
    throw new ApiError(400, `Program must be one of: ${VALID_PROGRAMS.join(', ')}.`);
  }

  if (role === 'programHead' && !rawProgram) {
    throw new ApiError(400, 'Program Heads must be assigned a degree program (BSIT, BSIS, BLIS, or BSCS).');
  }

  return {
    email,
    fullName,
    role,
    program: rawProgram,
    section: rawSection,
    studentId: role === 'student' ? rawStudentId : null,
    assignedSections: role === 'teacher' || role === 'programHead' ? assignedSections : [],
  };
}

// POST /api/admin/users — Pre-provision institutional account (FDD 1.3)
router.post('/users', async (req, res) => {
  const clean = parseUserPayload(req.body || {}, true);

  const { rows } = await query(
    `
    INSERT INTO users (email, full_name, student_id, role, program, section, assigned_sections)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, email, full_name, student_id, role, program, section, assigned_sections, created_at
    `,
    [
      clean.email,
      clean.fullName,
      clean.studentId,
      clean.role,
      clean.program,
      clean.section,
      clean.assignedSections,
    ]
  );

  res.status(201).json({ user: serializeUser(rows[0]) });
});

// PATCH /api/admin/users/:id — Update user role & assignments (FDD 1.3)
router.patch('/users/:id', async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ApiError(400, 'Invalid user ID.');
  }

  const existingRes = await query(
    `SELECT id, email, full_name, student_id, role, program, section, assigned_sections FROM users WHERE id = $1`,
    [userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new ApiError(404, 'User not found.');
  }

  const merged = {
    email: existing.email,
    fullName: req.body?.fullName !== undefined ? req.body.fullName : existing.full_name,
    role: req.body?.role !== undefined ? req.body.role : existing.role,
    program: req.body?.program !== undefined ? req.body.program : existing.program,
    section: req.body?.section !== undefined ? req.body.section : existing.section,
    studentId: req.body?.studentId !== undefined ? req.body.studentId : existing.student_id,
    assignedSections:
      req.body?.assignedSections !== undefined
        ? req.body.assignedSections
        : existing.assigned_sections,
  };

  const clean = parseUserPayload(merged, false);

  const { rows } = await query(
    `
    UPDATE users
    SET full_name = $1,
        student_id = $2,
        role = $3,
        program = $4,
        section = $5,
        assigned_sections = $6
    WHERE id = $7
    RETURNING id, email, full_name, student_id, role, program, section, assigned_sections, created_at
    `,
    [
      clean.fullName,
      clean.studentId,
      clean.role,
      clean.program,
      clean.section,
      clean.assignedSections,
      userId,
    ]
  );

  res.json({ user: serializeUser(rows[0]) });
});

export default router;
