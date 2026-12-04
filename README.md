# CSPC A.C.C.E.S.S.

**Automated Computer Center, Equipment, Schedule, and Support System**  
Full-stack laboratory management platform for the College of Computer Studies (Camarines Sur Polytechnic Colleges).

- **Frontend:** React 18 (Vite) + Tailwind CSS + React Router + Chart.js (`react-chartjs-2`)
- **Backend:** Node.js + Express 5 REST API (`/api/*`) + Vercel Serverless Function (`api/index.js`)
- **Database:** PostgreSQL (`pg` pool via `DATABASE_URL`, with `database/schema.sql` and `database/seed.sql`)
- **Authentication:** Google OAuth 2.0 (`@react-oauth/google` + `google-auth-library`) with `@my.cspc.edu.ph` institutional domain enforcement and signed HTTP-only JWT cookies
- **Workstation Statuses (Row 3.6 + Module 4.0):** `Available`, `Occupied`, `Pending / Reported`, `Under Maintenance`, `Out of Order`, and `Unavailable`

---

## Things Still Needed To Be Done (Your Setup & Deployment Checklist)

The full codebase (including the `Out of Order` status across the database, API, UI, and tests) is now pushed to GitHub (`main`). Follow the steps below to wire up your external services (PostgreSQL, Google OAuth 2.0, and Vercel environment variables) so `https://cspcaccess.vercel.app` runs end-to-end in production.

---

### 1. Provision a Cloud PostgreSQL Database (`DATABASE_URL`)

In production (`NODE_ENV=production`, including Vercel), [`server/db.js`](server/db.js) requires `DATABASE_URL` and returns HTTP `500` if it is missing.

1. Create a free PostgreSQL database on **Supabase** or **Neon** (or use a local PostgreSQL 14+ instance).
2. Copy the PostgreSQL connection string:
   ```text
   postgresql://USER:PASSWORD@HOST:PORT/DATABASE
   ```
   - **Supabase note:** Use the **Session** or **Transaction Pooler** URI so IPv4/serverless connections work reliably. SSL is enabled automatically by [`server/db.js`](server/db.js) and [`database/init.js`](database/init.js) for all non-localhost hosts (unless `PGSSLMODE=disable` is set).
   - **Local dev note:** When running locally via `npm run dev` (non-production), if `DATABASE_URL` is omitted, [`server/db.js`](server/db.js) automatically boots an embedded local PGlite instance (`.pglite-dev-db/`) seeded with `schema.sql` and `seed.sql`.

---

### 2. Configure Google OAuth 2.0 (`GOOGLE_CLIENT_ID` & `VITE_GOOGLE_CLIENT_ID`)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create your project.
2. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External** (or **Internal** if under your institutional Google Workspace org).
   - Fill in App Name (`CSPC A.C.C.E.S.S.`), support email, and developer contact email.
   - If still in Testing mode, add your `@my.cspc.edu.ph` test accounts under **Test users**, or publish the app.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Add **Authorized JavaScript origins**:
     - `http://localhost:5173` (local Vite dev server)
     - `http://localhost:3001` (optional local Express preview)
     - `https://cspcaccess.vercel.app` (live production URL)
4. Copy the generated **Client ID** (`*.apps.googleusercontent.com`)—you will set it as both `GOOGLE_CLIENT_ID` (backend verification) and `VITE_GOOGLE_CLIENT_ID` (frontend Google Sign-In button).

> **Domain Guard (`TC-02`):** [`server/middleware/auth.js`](server/middleware/auth.js) and [`server/routes/auth.js`](server/routes/auth.js) strictly reject any account not ending in `@my.cspc.edu.ph` with HTTP `403`.

---

### 3. Generate `JWT_SECRET` & Set Up Local `.env` (for Local Dev & DB Init)

In production (`NODE_ENV=production`), [`server/middleware/auth.js`](server/middleware/auth.js) requires `JWT_SECRET` to sign and verify the `cspc_access_token` HTTP-only cookie.

1. Create `.env` from `.env.example`:
   ```powershell
   Copy-Item .env.example .env
   ```
   *(macOS/Linux: `cp .env.example .env`)*

2. Generate a strong 64-character hex secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Fill in `.env`:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE"
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   VITE_GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   JWT_SECRET="paste-64-char-hex-secret-here"

   # Set to "true" to enable the 4-persona Defense Mode switcher on /login
   # Set to "false" for strict Google OAuth 2.0 sign-in only
   ENABLE_DEMO_LOGIN="true"
   VITE_ENABLE_DEMO_LOGIN="true"

   # Ensures schedule enforcement evaluates in Philippine Standard Time on UTC servers
   APP_TIMEZONE="Asia/Manila"
   PORT=3001
   ```

---

### 4. Initialize PostgreSQL Schema & Seed Data

Run [`database/init.js`](database/init.js) against your `DATABASE_URL` to apply [`database/schema.sql`](database/schema.sql) and [`database/seed.sql`](database/seed.sql):

```bash
npm install
npm run db:init
```

*(Alternatively, execute directly with `psql`:)*
```bash
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
```

> **Note if upgrading an existing database:** Because the `Out of Order` status added `workstations.manual_out_of_order` and expanded the `CHECK`/unique index constraints (`'out_of_order'` / `'OUT_OF_ORDER'`), if you already ran an earlier version of `schema.sql` on your cloud DB, either run on a fresh database or drop the existing tables first before running `npm run db:init`:
> ```sql
> DROP TABLE IF EXISTS incident_tickets, usage_sessions, class_schedules, workstations, rooms, users CASCADE;
> ```

#### What Gets Seeded
- **9 CCS Laboratories (72 PCs: `PC-01`–`PC-72`):** `ITLAB 1`, `ITLAB 2`, `NAS LAB`, `MAC LAB`, `CS Lab`, `Rise Lab`, `LIS Lab`, `Aircode`, and `Open Lab`.
- **Seeded Institutional Accounts (`@my.cspc.edu.ph`):**
  | Email | Name | Role | Program / Section |
  | :--- | :--- | :--- | :--- |
  | `arivera@my.cspc.edu.ph` | Alex Rivera | `admin` | IT Administrator |
  | `proghead.bsit@my.cspc.edu.ph` | Dr. Maria Santos | `programHead` | `BSIT` (`BSIT 3B`) |
  | `delacruz@my.cspc.edu.ph` | Ma'am Dela Cruz | `teacher` | `BSIT 3A`, `BSCS 3A` |
  | `judelacruz@my.cspc.edu.ph` | Juan Dela Cruz | `student` | `2024-00125` • `BSIT 3A` |
- **Sample Schedules & Tickets:** `SCH-001`–`SCH-009`, Juan Dela Cruz's `PC-15` session linked to `INC-10` (`PENDING`), `PC-17` linked to `INC-11` (`UNDER_MAINTENANCE`), `PC-08` linked to `INC-12` (`OUT_OF_ORDER`), `PC-32` & `PC-64` (`unavailable`), and historical `INC-09` (`RESOLVED`).

> **Real Google Sign-In Roles:** Any `@my.cspc.edu.ph` account not pre-seeded is auto-created with role `student`. An IT Administrator can promote accounts to `teacher`, `programHead`, or `admin` (and set Student IDs / sections) under **System Settings → Institutional Users & RBAC**.

---

### 5. Configure Environment Variables & Redeploy on Vercel (`cspcaccess.vercel.app`)

[`vercel.json`](vercel.json) is configured to build Vite into `dist/`, route `/api/*` to [`api/index.js`](api/index.js), and serve all SPA routes from `/index.html`.

1. Open **Vercel Dashboard → Your Project (`cspcaccess`) → Settings → Environment Variables**.
2. Add these variables for **Production** (and **Preview** if testing preview branches):
   - `DATABASE_URL` = your Supabase/Neon PostgreSQL connection string
   - `GOOGLE_CLIENT_ID` = your Google OAuth 2.0 Web Client ID
   - `VITE_GOOGLE_CLIENT_ID` = same Google OAuth 2.0 Web Client ID
   - `JWT_SECRET` = your generated 64-char hex secret
   - `ENABLE_DEMO_LOGIN` = `"true"` (for live defense panelist testing) or `"false"` (Google OAuth only)
   - `VITE_ENABLE_DEMO_LOGIN` = same value as `ENABLE_DEMO_LOGIN`
   - `APP_TIMEZONE` = `"Asia/Manila"`
3. Make sure you ran `npm run db:init` (Step 4) against the same `DATABASE_URL`.
4. Trigger a **Redeploy** in Vercel (**Deployments → ⋮ → Redeploy**) so Vite bakes the `VITE_*` variables into the production client bundle.

---

### 6. Local Commands Reference

```bash
# Run Express API (:3001) + Vite React dev server (:5173)
npm run dev

# Run the automated integration test suite (TC-01 to TC-22 + Row 3.6 Out of Order)
npm test

# Build production React bundle into dist/
npm run build
```

- Open **`http://localhost:5173`** during local development (`vite.config.js` proxies `/api/*` to `http://localhost:3001`).
- If testing `npm start` locally over plain `http://localhost:3001`, leave `NODE_ENV` unset (not `production`), since [`server/middleware/auth.js`](server/middleware/auth.js) marks session cookies `secure: true` in production (HTTPS).

---

### Troubleshooting Quick Reference

| Issue / Error | Cause & Fix |
| :--- | :--- |
| `500: Server database is not configured. Set the DATABASE_URL environment variable.` | `NODE_ENV=production` is active without `DATABASE_URL`. Set `DATABASE_URL` in Vercel/Environment Variables and run `npm run db:init`. |
| `500: Server JWT_SECRET is not configured.` | `NODE_ENV=production` is active without `JWT_SECRET`. Generate and set `JWT_SECRET`. |
| `403: Access denied. Please use your @my.cspc.edu.ph institutional account.` | Expected domain guard (`TC-02`) rejecting non-CSPC emails (`@gmail.com`, etc.). Sign in with an `@my.cspc.edu.ph` account. |
| Google Sign-In popup error (`origin_mismatch`) | Add `http://localhost:5173` and `https://cspcaccess.vercel.app` under **Authorized JavaScript origins** in Google Cloud Console. |
| Demo persona cards missing on `/login` | Both `ENABLE_DEMO_LOGIN` and `VITE_ENABLE_DEMO_LOGIN` must be `"true"`, followed by a Vercel redeploy. |
| Student check-in blocked during expected class hours | Confirm `APP_TIMEZONE="Asia/Manila"` is set and verify the day/time window in **Class Schedules**. |
