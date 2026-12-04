# CSPC A.C.C.E.S.S.
**Automated Computer Center, Equipment, Schedule, and Support System**  
*Camarines Sur Polytechnic Colleges — College of Computer Studies (CCS)*

Full-stack web application built with **React (Vite) + Tailwind CSS + Chart.js + Express.js + PostgreSQL + Google OAuth 2.0**, designed for deployment on Vercel (`cspcaccess.vercel.app`) and aligned with the system concept paper, FDD/DFD Level 0 & 1 data stores (`D1`–`D5`), and System Test Cases `TC-01` through `TC-22`.

---

## What Works Automatically Out of the Box

- **Zero-Config Non-Persisting PostgreSQL Mode:** If `DATABASE_URL` is not configured, the Express API automatically runs an embedded in-memory PostgreSQL engine (`@electric-sql/pglite`) initialized with `database/schema.sql` and `database/seed.sql` (all 9 CCS labs, 72 PCs, 4 institutional roles, schedules, sessions, and tickets). *(Data resets on server restart or Vercel serverless cold starts.)*
- **Live Defense Presentation Mode:** Enabled by default unless `ENABLE_DEMO_LOGIN=false`, allowing panelists to test all 4 `@my.cspc.edu.ph` roles seamlessly while keeping non-`@my.cspc.edu.ph` domain rejection (`TC-02`) strictly active.

---

## Things You Need To Do (Setup & Deployment Checklist)

Even though the app works immediately in non-persisting demo mode after pushing to GitHub, follow these steps when you are ready for **live Google OAuth 2.0** and/or **persistent cloud PostgreSQL**:

### 1. Set Up Google OAuth 2.0 (Required for Real `@my.cspc.edu.ph` Sign-In)
1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Go to **APIs & Services → OAuth consent screen**:
   - Configure the app name (`CSPC A.C.C.E.S.S.`) and support email.
   - If using CSPC Google Workspace, choose **Internal**; otherwise choose **External** and add test users if still in Testing mode.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Add **Authorized JavaScript origins**:
     - `https://cspcaccess.vercel.app`
     - `http://localhost:5173` (for local Vite dev)
     - `http://localhost:3001` (for local `npm start`)
4. Copy your **Client ID** (`...apps.googleusercontent.com`) — you will paste this into `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`.

### 2. Configure Environment Variables on Vercel
In **Vercel Dashboard → Your Project (`cspcaccess`) → Settings → Environment Variables**, add:

| Variable | Required? | Value / Notes |
| :--- | :--- | :--- |
| `JWT_SECRET` | Recommended | Random 64-char hex string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `GOOGLE_CLIENT_ID` | For Google Login | Your Google OAuth 2.0 Web Client ID |
| `VITE_GOOGLE_CLIENT_ID` | For Google Login | Same Google OAuth 2.0 Web Client ID (used at Vite build time) |
| `ENABLE_DEMO_LOGIN` | Optional | `"true"` (default) to show the 4 Defense Persona buttons; set `"false"` to require Google OAuth only |
| `VITE_ENABLE_DEMO_LOGIN` | Optional | Match `ENABLE_DEMO_LOGIN` (`"true"` or `"false"`) |
| `APP_TIMEZONE` | Recommended | `"Asia/Manila"` so schedule windows evaluate in Philippine Standard Time |
| `DATABASE_URL` | Optional | Omit to keep non-persisting in-memory PostgreSQL; add a **Supabase** or **Neon** connection string for persistent storage |

> **Important:** After adding or editing any `VITE_*` variable in Vercel, trigger a **Redeploy** so Vite bakes the updated value into `dist/`.

### 3. (Optional) Connect a Persistent PostgreSQL Database (Supabase or Neon)
If you want sessions, tickets, and schedule edits to persist permanently across serverless cold starts:
1. Create a free PostgreSQL database on **Supabase** or **Neon** and copy the connection string (`postgresql://...`).
2. Add it as `DATABASE_URL` in your local `.env` and in **Vercel → Environment Variables**.
3. Run the database initializer once from your terminal to create all 5 DFD tables and seed data:
   ```bash
   npm run db:init
   ```
   *(Or run `database/schema.sql` followed by `database/seed.sql` directly in the Supabase SQL Editor.)*

### 4. Check Vercel Project Settings
1. Verify **Vercel → Settings → Build & Development Settings** uses the defaults from `vercel.json` (`Build Command`: `npm run build`, `Output Directory`: `dist`, `Framework Preset`: `Vite`).
2. After Vercel finishes deploying from your GitHub `main` push, visit **`https://cspcaccess.vercel.app`** and test:
   - Logging in with each of the 4 seeded `@my.cspc.edu.ph` personas (or Google Sign-In)
   - Domain guard rejection with `test.outsider@gmail.com` (`TC-02`)
   - Switching between all **9 CCS Laboratories** (`TC-14`)

---

## Local Development Commands

```bash
# Install dependencies
npm install

# Run Express API (:3001) + Vite React frontend (:5173) together
npm run dev

# Build React production bundle into dist/
npm run build

# Run full-stack production build locally on http://localhost:3001
npm start

# Run automated PostgreSQL + Express API test suite (TC-01 to TC-22)
npm test
```

---

## Seeded Institutional Accounts (`@my.cspc.edu.ph`)

| Persona | Email | Role | Scope |
| :--- | :--- | :--- | :--- |
| Alex Rivera | `arivera@my.cspc.edu.ph` | `admin` | All 9 labs (72 PCs), tickets, audit logs, settings |
| Dr. Maria Santos | `proghead.bsit@my.cspc.edu.ph` | `programHead` | `BSIT` schedule CRUD + `BSIT 3B` monitoring |
| Ma'am Dela Cruz | `delacruz@my.cspc.edu.ph` | `teacher` | `BSIT 3A`, `BSCS 3A` monitoring & ticket queue |
| Juan Dela Cruz | `judelacruz@my.cspc.edu.ph` | `student` | ID `2024-00125`, section `BSIT 3A` |
