import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { ApiError } from './errorHandler.js';

export const AUTH_COOKIE_NAME = 'cspc_access_token';
export const CSPC_EMAIL_DOMAIN = '@my.cspc.edu.ph';
export const DOMAIN_DENIED_MESSAGE =
  'Access denied. Please use your @my.cspc.edu.ph institutional account.';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new ApiError(500, 'Server JWT_SECRET is not configured.');
  }
  return secret || 'cspc-access-dev-jwt-secret-2026';
}

export function isAllowedCspcEmail(email) {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0) return false;
  return normalized.slice(atIndex) === CSPC_EMAIL_DOMAIN;
}

export function signSessionCookie(res, user) {
  const token = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn: '12h' }
  );

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });

  return token;
}

export function clearSessionCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

export function serializeUser(row) {
  if (!row) return null;
  const initials = String(row.full_name || row.email || 'CS')
    .replace(/^(Dr\.|Sir|Ma'am|Ma’am)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    studentId: row.student_id || null,
    role: row.role,
    program: row.program || null,
    section: row.section || null,
    assignedSections: Array.isArray(row.assigned_sections) ? row.assigned_sections : [],
    initials: initials || 'CS',
    createdAt: row.created_at,
  };
}

export async function requireAuth(req, _res, next) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  const headerAuth = req.headers.authorization;
  const bearerToken =
    headerAuth && headerAuth.startsWith('Bearer ') ? headerAuth.slice(7).trim() : null;
  const token = cookieToken || bearerToken;

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in with your @my.cspc.edu.ph account.');
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    throw new ApiError(401, 'Your session has expired or is invalid. Please sign in again.');
  }

  if (!isAllowedCspcEmail(payload.email)) {
    throw new ApiError(403, DOMAIN_DENIED_MESSAGE);
  }

  const { rows } = await query(
    `SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
     FROM users
     WHERE id = $1`,
    [payload.sub]
  );

  const userRow = rows[0];
  if (!userRow) {
    throw new ApiError(401, 'Authenticated user account no longer exists.');
  }

  if (!isAllowedCspcEmail(userRow.email)) {
    throw new ApiError(403, DOMAIN_DENIED_MESSAGE);
  }

  req.user = serializeUser(userRow);
  return next();
}

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required.');
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(
        403,
        `Access denied. Required role: ${allowedRoles.join(' or ')}.`
      );
    }
    return next();
  };
}
