import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: '.env.local' });
dotenv.config();

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let pgPool = null;
let pgliteInstance = null;
let pgliteInitPromise = null;
let pgliteTxQueue = Promise.resolve();

function createPgPool() {
  const connectionString = process.env.DATABASE_URL;
  const useSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) &&
    process.env.PGSSLMODE !== 'disable';

  const pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err);
  });

  return pool;
}

async function readDatabaseSql(filename) {
  const primary = path.join(ROOT_DIR, 'database', filename);
  try {
    return await fs.readFile(primary, 'utf8');
  } catch {
    const fallback = path.join(process.cwd(), 'database', filename);
    return fs.readFile(fallback, 'utf8');
  }
}

async function getPglite() {
  if (pgliteInstance) return pgliteInstance;
  if (pgliteInitPromise) return pgliteInitPromise;

  pgliteInitPromise = (async () => {
    const { PGlite } = await import('@electric-sql/pglite');

    // Use in-memory PostgreSQL on Vercel serverless / test / production (read-only fs safe),
    // and optionally persist locally in `.pglite-dev-db` during local dev unless disabled.
    const useInMemory =
      process.env.NODE_ENV === 'test' ||
      process.env.NODE_ENV === 'production' ||
      Boolean(process.env.VERCEL) ||
      process.env.PGLITE_IN_MEMORY === 'true';

    const dataDir = useInMemory ? undefined : path.join(ROOT_DIR, '.pglite-dev-db');

    const db = new PGlite(dataDir);
    const [schemaSql, seedSql] = await Promise.all([
      readDatabaseSql('schema.sql'),
      readDatabaseSql('seed.sql'),
    ]);

    await db.exec(schemaSql);
    const existingUsers = await db.query('SELECT COUNT(*)::int AS cnt FROM users');
    if ((existingUsers.rows?.[0]?.cnt || 0) === 0 || useInMemory) {
      await db.exec(seedSql);
    }

    if (process.env.NODE_ENV !== 'test') {
      console.log(
        `[CSPC A.C.C.E.S.S.] DATABASE_URL not set — running ${
          useInMemory ? 'in-memory (non-persisting)' : 'local embedded'
        } PostgreSQL (PGlite) with schema.sql + seed.sql.`
      );
    }

    pgliteInstance = db;
    return db;
  })();

  return pgliteInitPromise;
}

export async function query(text, params = []) {
  if (process.env.DATABASE_URL) {
    if (!pgPool) pgPool = createPgPool();
    return pgPool.query(text, params);
  }

  const db = await getPglite();
  return db.query(text, params);
}

export async function withTransaction(workFn) {
  if (process.env.DATABASE_URL) {
    if (!pgPool) pgPool = createPgPool();
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await workFn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const db = await getPglite();
  const runTx = async () => {
    await db.exec('BEGIN');
    try {
      const clientAdapter = {
        query: (text, params = []) => db.query(text, params),
      };
      const result = await workFn(clientAdapter);
      await db.exec('COMMIT');
      return result;
    } catch (err) {
      await db.exec('ROLLBACK');
      throw err;
    }
  };

  const next = pgliteTxQueue.then(runTx, runTx);
  pgliteTxQueue = next.catch(() => {});
  return next;
}

export async function recomputeWorkstationStatus(clientOrDb, workstationId) {
  const executor = clientOrDb || { query };
  const { rows } = await executor.query(
    `
    UPDATE workstations w
    SET derived_status = CASE
      WHEN w.manual_unavailable THEN 'unavailable'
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
    updated_at = NOW()
    WHERE w.id = $1
    RETURNING id, pc_code, room_id, cpu, ram, os, manual_unavailable, derived_status, updated_at
    `,
    [workstationId]
  );
  return rows[0] || null;
}

export async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
    pgliteInitPromise = null;
  }
}
