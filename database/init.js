import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: '.env.local' });
dotenv.config();

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      'ERROR: DATABASE_URL is not set. Configure DATABASE_URL in .env (or .env.local) before running npm run db:init.'
    );
    process.exit(1);
  }

  const useSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) &&
    process.env.PGSSLMODE !== 'disable';

  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  try {
    const schemaSql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    const seedSql = await fs.readFile(path.join(__dirname, 'seed.sql'), 'utf8');

    console.log('Applying database/schema.sql...');
    await pool.query(schemaSql);

    console.log('Applying database/seed.sql...');
    await pool.query(seedSql);

    const summary = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users)::int AS users,
        (SELECT COUNT(*) FROM rooms)::int AS rooms,
        (SELECT COUNT(*) FROM workstations)::int AS workstations,
        (SELECT COUNT(*) FROM class_schedules)::int AS schedules,
        (SELECT COUNT(*) FROM usage_sessions)::int AS sessions,
        (SELECT COUNT(*) FROM incident_tickets)::int AS tickets
    `);

    console.log('Database initialized successfully:', summary.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
