# Student Meal & Budget Planner (MERN Edition)

A responsive full-stack web application that helps university hostel students plan weekly meals, stay within a fixed weekly food budget, discover budget-friendly community meal ideas, and swap expensive meals in one click.

- **Assignment 1:** Browser-only prototype (semantic HTML, CSS, vanilla JS).
- **Assignment 2:** Server-backed PHP 8 + PDO + SQLite persistence, sessions, CSRF protection, and JSON API (preserved under `public/`, `src/`, `database/`, `tests/`).
- **Assignment 3 (current):** Full **React 19 + Express 5 + MongoDB (Mongoose)** implementation with a redesigned Bento Dashboard UI/UX, **Role-Aware Access Control (`student` / `admin`)**, **Community Meal Ideas Library with Moderation**, **Smart Budget-Swap Suggestions**, **Weekly Calendar Grid & Card List views**, **Admin Oversight Dashboard**, and single-service **Render Free Tier** deployment support.

## Live Deployment & Repository

- **Render Production App:** `https://std-meal-and-budget-planner.onrender.com` *(configured via `render.yaml` for Render Free Tier; update URL if Render assigns a different subdomain)*
- **GitHub Repository:** https://github.com/FullSilicon-Alchemist/stdMealAndBudgetPlanner
- **Assignment 2 Legacy Static Demo (GitHub Pages):** https://fullsilicon-alchemist.github.io/stdMealAndBudgetPlanner/

## Default Demo Accounts

The database automatically seeds on startup when empty (`AUTO_SEED=true`), or manually via `npm run seed:fresh`.

| Email | Role | Default Password | Pre-seeded Data |
| --- | --- | --- | --- |
| `admin@example.com` | `admin` | `Admin#2026` | Full moderation queue & user budget oversight |
| `mharoonabid@example.com` | `student` | `Student#2026` | 10 sample weekly meals (Rs 1,570 / Rs 2,000) |
| `mhbutt@example.com` | `student` | `Hostel#2026` | 3 meals (Rs 650 / Rs 500 — over budget) + 1 pending meal idea |

> Override demo passwords in production with `SEED_ADMIN_PASSWORD`, `SEED_STUDENT_PASSWORD`, and `SEED_SECOND_STUDENT_PASSWORD`.

## Mapping from PHP / SQLite Data Model to MongoDB Collections

| Assignment 2 (SQLite Table) | Assignment 3 (MongoDB Collection) | Key Schema Changes & Notes |
| --- | --- | --- |
| `users` (`id`, `email`, `display_name`, `password_hash`, `weekly_budget`, `created_at`) | `users` (`_id`, `email`, `displayName`, `passwordHash`, `role`, `weeklyBudget`, `createdAt`, `updatedAt`) | Auto-increment `id` replaced by `ObjectId`; snake_case mapped to camelCase; added `role` (`'student' \| 'admin'`) for RBAC; `passwordHash` excluded by default (`select: false`) and hashed with bcrypt. |
| `meals` (`id`, `user_id`, `name`, `day`, `meal_type`, `cost`, `calories`, `prep_minutes`, `created_at`, `updated_at`) | `meals` (`_id`, `owner`, `name`, `day`, `type`, `cost`, `calories`, `prep`, `sourceIdea`, `createdAt`, `updatedAt`) | Foreign key `user_id` replaced by `owner` (`ObjectId` ref `User`); compound unique index `{ owner: 1, day: 1, type: 1 }` preserves one meal per slot per user; added `sourceIdea` (`ObjectId` ref `MealIdea`) to link community-sourced meals. |
| *(New in Assignment 3)* | `mealideas` (`_id`, `name`, `type`, `cost`, `calories`, `prep`, `tags`, `notes`, `status`, `createdBy`, `reviewedBy`, `reviewNote`, `timesPlanned`, `createdAt`, `updatedAt`) | New collection powering the **Community Meal Ideas Library**, student submission moderation (`pending` / `approved` / `rejected`), popularity tracking (`timesPlanned`), and **Smart Budget-Swap** suggestions. |

## Core Features & Assignment 3 Additions

1. **Redesigned Responsive React UI/UX:**
   - Sticky glassmorphic navigation bar with role-aware tabs (`My Plan`, `Meal Ideas`, and `Admin` for administrators with a live pending-review count badge).
   - Bento summary dashboard with animated weekly budget gauge, inline budget editor with presets, 4 KPI tiles, 7-day visual spending bar chart, and meal-type split.
   - Dual meal views: **Card List** and interactive **7-Day Weekly Grid** (click any empty cell to pre-fill that day and slot).
   - Split-screen Sign-In / Registration view with one-click demo account quick-fill and password visibility toggle.
   - Auto / Light / Dark theme toggle persisted safely in `localStorage` (`mbp-theme`), clean print styles, and accessible native `<dialog>` modals.
   - Clear **loading** (spinners & shimmer skeletons), **empty** (empty plan & no filter matches), **success** (status banners), and **error** (field-level + retryable error boxes) states.
2. **Community Meal Ideas Library & Smart Budget Swaps (New Feature):**
   - Search, filter by type/tag/max cost/status, sort, and paginate community-contributed meal ideas.
   - Students submit new ideas (`pending`), can edit/delete only while `pending`, and can add any `approved` idea directly to their weekly plan (`POST /api/ideas/:id/plan`) with slot-conflict handling.
   - **Smart Budget Swaps:** MongoDB aggregation compares each student's priciest meals against cheaper approved ideas of the same meal type and offers one-click money-saving swaps.
3. **Role-Aware Access Control (`student` vs `admin`):**
   - Admins review pending ideas (`approved` / `rejected` with review notes), publish ideas directly as approved, edit/delete any idea, monitor all accounts' budget health (over-budget users highlighted first), and promote/demote users (changes take effect immediately on the next request; admins cannot change their own role).

## Express REST API Reference

All endpoints use one JSON envelope: `{"ok": true, "data": ...}` or `{"ok": false, "error": {"code", "message", "fields?"}}`.

| Method | Endpoint | Access | Purpose & Status Codes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & MongoDB readiness probe (`200` / `503`) |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register student account, bcrypt hash, HttpOnly JWT cookie (`201`, `409`, `422`, `429`) |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate with generic error on failure (`200`, `401`, `422`, `429`) |
| `POST` | `/api/auth/logout` | Public | Clear auth cookie (`204`) |
| `GET` | `/api/auth/me` | Authenticated | Current user profile & live role (`200`, `401`) |
| `GET` | `/api/me/summary` | Authenticated | MongoDB `$facet` totals, per-day/type breakdown & smart swaps (`200`, `401`) |
| `PUT` | `/api/me/budget` | Authenticated | Save weekly budget Rs 100–100,000 (`200`, `422`) |
| `GET` | `/api/meals?q=&day=&type=&max=&sort=` | Authenticated (own) | List, search, filter, and sort own meals (`200`, `422`) |
| `GET` | `/api/meals/slot?day=&type=` | Authenticated (own) | Check whether a day/type slot is open (`200`, `422`) |
| `POST` | `/api/meals` | Authenticated (own) | Create meal; `replace: true` swaps conflict (`201`, `409`, `422`) |
| `GET` | `/api/meals/:id` | Owner only | Read single meal (`200`, `400`, `404`) |
| `PUT` | `/api/meals/:id` | Owner only | Update meal with slot check (`200`, `400`, `404`, `409`, `422`) |
| `DELETE` | `/api/meals/:id` | Owner only | Delete one meal (`204`, `400`, `404`) |
| `DELETE` | `/api/meals?all=true` | Owner only | Clear all own meals (`200`, `400`) |
| `POST` | `/api/meals/sample` | Owner only | Restore the 10 sample student meals (`200`) |
| `GET` | `/api/ideas?q=&type=&tag=&max=&status=&sort=&page=&limit=` | Authenticated | Browse/filter visible ideas with pagination (`200`, `422`) |
| `POST` | `/api/ideas` | Authenticated | Submit idea (`pending` for student, `approved` for admin) (`201`, `422`) |
| `GET` | `/api/ideas/:id` | Visible to viewer | Read single idea (`200`, `400`, `404`) |
| `PUT` | `/api/ideas/:id` | Author (pending) or Admin | Edit idea (`200`, `400`, `403`, `404`, `422`) |
| `DELETE` | `/api/ideas/:id` | Author (pending) or Admin | Delete idea (`204`, `400`, `403`, `404`) |
| `PATCH` | `/api/ideas/:id/review` | Admin only | Approve or reject idea with optional note (`200`, `400`, `403`, `404`, `422`) |
| `POST` | `/api/ideas/:id/plan` | Authenticated | Add approved idea to weekly plan (`201`, `400`, `404`, `409`, `422`) |
| `GET` | `/api/admin/overview?q=&over=` | Admin only | Platform KPIs & per-user budget health (`200`, `401`, `403`, `422`) |
| `PATCH` | `/api/admin/users/:id/role` | Admin only | Promote/demote user role; self-change blocked (`200`, `400`, `403`, `404`, `409`, `422`) |

## Security Controls

- **Password Hashing:** `bcryptjs` with configurable cost factor (`BCRYPT_ROUNDS=12`).
- **Authentication:** Signed JWT stored in an `HttpOnly`, `SameSite=Strict`, `Secure` (in production) cookie (`mbp_token`). Every protected request re-checks the live user record in MongoDB so role changes or account removals apply immediately.
- **CSRF & Origin Enforcement:** Mutating `/api/*` requests reject foreign `Origin` headers (`403 bad_origin`) while seamlessly trusting configured `CLIENT_ORIGIN` and same-origin reverse-proxy hosts on Render.
- **Server-Side Validation & NoSQL Injection Protection:** Every string, number, enum, ObjectId, and query filter is validated strictly on the server (rejecting operator objects like `{ "$gt": "" }`, floats, and script characters; escaping regex metacharacters in search queries).
- **Rate Limiting & Headers:** `express-rate-limit` throttles `/api/auth/login` and `/api/auth/register` (`429`); `helmet` enforces Content-Security-Policy and security headers; `app.set('trust proxy', 1)` supports Render's reverse proxy.
- **Secrets Management:** Real secrets live exclusively in environment variables (`server/.env` is ignored by `.gitignore`; only `server/.env.example` is tracked).

## Local Development Setup

**Prerequisites:** Node.js `>= 20.12` and MongoDB (local `mongod` or a free MongoDB Atlas cluster).

```bash
# 1. Install dependencies across workspaces
npm install

# 2. Configure environment variables
cp server/.env.example server/.env
# Edit server/.env and set a strong JWT_SECRET (32+ chars) and MONGODB_URI

# 3. Seed default accounts, meals, and community ideas (optional; auto-seeds if DB is empty)
npm run seed:fresh

# 4. Run Express API (port 4000) and Vite React dev server (port 5173) in two terminals
npm run dev:server
npm run dev:client
```

Open `http://localhost:5173`.

## Production Build & Automated Tests

```bash
# Run all 50 backend API tests (Node test runner + Supertest + MongoMemoryServer) + React UI tests (Vitest)
npm test

# Build React bundle into client/dist and run single-server production mode
npm run build
npm start
```

## Deploying on Render (Free Tier)

This repository is pre-configured for **single-service deployment on Render's free Web Service tier** (Express serves both `/api/*` and the compiled React SPA in `client/dist`, eliminating cross-site cookie issues and keeping everything inside one free web service):

1. Create a free **MongoDB Atlas M0** cluster, create a database user, allow network access (`0.0.0.0/0` for Render's dynamic IPs), and copy your `mongodb+srv://...` connection string.
2. Push this repository to GitHub (never commit `server/.env`).
3. On [Render](https://render.com), click **New + → Blueprint** (using `render.yaml`) or **New + → Web Service**:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `NODE_ENV=production`
     - `MONGODB_URI=<your MongoDB Atlas URI>`
     - `JWT_SECRET=<auto-generated 32+ char secret>`
     - `AUTO_SEED=true` (automatically populates the 3 default accounts and demo data on first boot since Render Free has no shell access)
4. Once live, Render sets `RENDER_EXTERNAL_URL` automatically and the server trusts it for same-origin requests.
