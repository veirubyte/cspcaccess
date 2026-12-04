import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import {
  AUTH_COOKIE_NAME,
  DOMAIN_DENIED_MESSAGE,
  clearSessionCookie,
  getJwtSecret,
  isAllowedCspcEmail,
   serializeUser,
  signSessionCookie,
} from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

const router = Router();
const oauthClient = new OAuth2Client();

let customTokenVerifier = null;

export function setGoogleTokenVerifierForTests(fn) {
  customTokenVerifier = fn;
}

export function isDemoModeEnabled() {
  if (
    process.env.ENABLE_DEMO_LOGIN === 'false' ||
    process.env.VITE_ENABLE_DEMO_LOGIN === 'false'
  ) {
    return false;
  }
  return true;
}

async function verifyGoogleCredential(idToken) {
  if (customTokenVerifier) {
    return customTokenVerifier(idToken);
  }

  const clientId =
    process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new ApiError(
      500,
      'GOOGLE_CLIENT_ID is not configured on the server.'
    );
  }

  try {
    const ticket = await oauthClient.verifyIdToken({
      idToken,
      audience: clientId,
    });
    return ticket.getPayload();
  } catch {
    throw new ApiError(401, 'Invalid or expired Google OAuth credential.');
  }
}

const DEMO_PERSONA_EMAILS = [
  'arivera@my.cspc.edu.ph',
  'proghead.bsit@my.cspc.edu.ph',
  'delacruz@my.cspc.edu.ph',
  'judelacruz@my.cspc.edu.ph',
];

router.get('/config', async (_req, res) => {
  const demoEnabled = isDemoModeEnabled();
  let demoPersonas = [];

  if (demoEnabled) {
    const { rows } = await query(
      `SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
       FROM users
       WHERE email = ANY($1::text[])
       ORDER BY CASE role
         WHEN 'admin' THEN 1
         WHEN 'programHead' THEN 2
         WHEN 'teacher' THEN 3
         WHEN 'student' THEN 4
         ELSE 5
       END`,
      [DEMO_PERSONA_EMAILS]
    );
    demoPersonas = rows.map(serializeUser);
  }

  res.json({
    googleClientId:
      process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '',
    demoLoginEnabled: demoEnabled,
    allowedDomain: '@my.cspc.edu.ph',
    demoPersonas,
  });
});

router.get('/me', async (req, res) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return res.json({ user: null });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (!isAllowedCspcEmail(payload.email)) {
      clearSessionCookie(res, req);
      return res.json({ user: null });
    }
    const { rows } = await query(
      `SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
       FROM users
       WHERE id = $1`,
      [payload.sub]
    );
    if (!rows[0] || !isAllowedCspcEmail(rows[0].email)) {
      clearSessionCookie(res, req);
      return res.json({ user: null });
    }
    return res.json({ user: serializeUser(rows[0]) });
  } catch {
    clearSessionCookie(res, req);
    return res.json({ user: null });
  }
});

router.post('/google', async (req, res) => {
  const credential = req.body?.credential || req.body?.idToken;
  if (!credential || typeof credential !== 'string') {
    throw new ApiError(400, 'Missing Google OAuth ID token credential.');
  }

  const payload = await verifyGoogleCredential(credential);
  const email = String(payload?.email || '').trim().toLowerCase();

  if (!payload || payload.email_verified === false || !email) {
    throw new ApiError(401, 'Google account email could not be verified.');
  }

  // TC-02: Strict @my.cspc.edu.ph institutional domain check
  if (!isAllowedCspcEmail(email)) {
    throw new ApiError(403, DOMAIN_DENIED_MESSAGE, {
      code: 'INVALID_DOMAIN',
    });
  }

  const fullName =
    String(payload.name || '').trim() ||
    email.split('@')[0].replace(/[._-]+/g, ' ');

  const existing = await query(
    `SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email]
  );

  let userRow = existing.rows[0];
  if (!userRow) {
    const inserted = await query(
      `INSERT INTO users (email, full_name, role)
       VALUES ($1, $2, 'student')
       RETURNING id, email, full_name, student_id, role, program, section, assigned_sections, created_at`,
      [email, fullName]
    );
    userRow = inserted.rows[0];
  }

  signSessionCookie(res, userRow, req);
  return res.json({ user: serializeUser(userRow) });
});

router.post('/demo', async (req, res) => {
  if (!isDemoModeEnabled()) {
    throw new ApiError(
      403,
      'Demo defense login mode is disabled in this environment.'
    );
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    throw new ApiError(400, 'Institutional email is required.');
  }

  // Keep TC-02 non-@my.cspc.edu.ph rejection strictly active even in Demo Mode
  if (!isAllowedCspcEmail(email)) {
    throw new ApiError(403, DOMAIN_DENIED_MESSAGE, {
      code: 'INVALID_DOMAIN',
    });
  }

  const { rows } = await query(
    `SELECT id, email, full_name, student_id, role, program, section, assigned_sections, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email]
  );

  const userRow = rows[0];
  if (!userRow) {
    throw new ApiError(
      404,
      `No seeded institutional account found for ${email}.`
    );
  }

  signSessionCookie(res, userRow, req);
  return res.json({ user: serializeUser(userRow) });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

export default router;
