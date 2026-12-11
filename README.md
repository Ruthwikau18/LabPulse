# LabPulse

LabPulse is a role-aware campus laboratory repair tracker. It follows a reported fault through technician assignment, repair notes, and independent verification. Equipment is not returned to `AVAILABLE` until verification succeeds.

The workspace starts as a React/Vite client and an Express/Mongoose API in a single npm-workspace monorepo. MongoDB data is the source of truth; the UI displays explicit empty/error states instead of invented metrics.

## What is implemented

- Public Home (`/`), About (`/about`), and Contact Us (`/contact`) landing pages with a top navbar (**Home**, **About**, **Contact Us**, **Login**) and a Contact Us inquiry form stored in MongoDB.
- Separate **User Login** (`/login`), **Registration** (`/register` — creates a standard user account without auto-login), and **Admin Login** (`/admin-login`) portals enforced on the backend.
- Administrator-only Website & Inquiries management (`/manage-site`) and full **Add / Edit / Delete** controls across users, labs, equipment, fault categories, and tickets (`DELETE /api/users/:id`, `/api/labs/:id`, `/api/equipment/:id`, `/api/fault-categories/:id`, `/api/issues/:id`).
- React dashboard, ticket queue (search, status/priority filtering, sorting, server-side pagination), equipment availability, verification queue, analytics, and sign-in views.
- Dedicated fault reporting page (`/report`) and quick report modal supporting priority (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) and optional fault image upload via Multer (JPG/PNG/WebP ≤ 3 MB) served through an authorization-checked attachment endpoint (`/api/issues/:id/attachment`).
- Personalized student overview with own report metrics and campus equipment availability.
- Ticket detail pages with protected image evidence preview, repair notes, verification records, inline workflow actions, and chronological status-history timeline.
- Live Socket.IO notification popover with unread counter and direct ticket navigation.
- Administrator-only account directory for creating campus accounts, filtering by role/status, editing identity/role, resetting temporary passwords, and deactivating/reactivating access with last-administrator protection.
- Self-service profile (`/profile`) and workspace preferences (`/settings`) pages, including current-password-verified password rotation.
- Administrator-only laboratory management (`/labs`) and equipment inventory (`/manage-inventory`) pages, including bulk Equipment CSV import (`POST /api/equipment/import`) and downloadable CSV template (`GET /api/equipment/template.csv`) plus sample CSV templates in `database/templates/`.
- Administrator-only fault-category directory for adding, filtering, and deactivating/reactivating report categories.
- Administrator-only audit log for reviewing ticket and catalog actions and opening ticket histories.
- Lab assistant/admin verification history with decision reasons and links back to ticket timelines.
- Technician-only repair history (`/my-work`) and queue scopes (`Available queue` vs `My assigned`) with inline repair actions.
- Analytics and reports page (`/analytics`) computing average resolution time, total/per-asset equipment downtime, repeat faults by `(equipment, category)`, priority breakdown, and weekly trends from MongoDB aggregations.
- Administrator-only, status/priority/lab-filtered ticket CSV export with spreadsheet-formula escaping.
- Express API with JWT authentication, role checks, validation, request limits, security headers, Multer upload limits, and `/health` check.
- MongoDB models for users, labs, equipment, categories, issues, assignments, repairs, verification, status history, and audit logs.
- Atomic ticket claiming and MongoDB transactions for report/repair/verification state changes.
- Local-only sample seeding (3 labs, 30 computers, 10 other items, four roles, and sample tickets).
- Responsive layouts and empty, loading, form-error, and API-error states.

The supplied social-media references could not be inspected without Instagram access. Visual choices follow the written brief, not guessed reel content.

## Run locally (Windows PowerShell)

Prerequisites: Node.js 22.12+ (or a supported current release), npm, and MongoDB Atlas or a local MongoDB **replica set**. Transactions in the core workflow require a replica set; a standalone `mongod` is not sufficient.

For an already installed local MongoDB Community Server, create a data folder and run the replica set in one PowerShell window:

```powershell
New-Item -ItemType Directory -Force C:\data\db
mongod --replSet rs0 --dbpath C:\data\db
```

In a second PowerShell window, initialize the replica set once:

```powershell
mongosh --eval "rs.initiate()"
```

The sample `.env` URI uses this `rs0` replica-set name.

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
notepad server\.env
notepad client\.env
npm install
```

Set `MONGODB_URI` to a replica-set/Atlas URI, `JWT_SECRET` to a unique random value of at least 32 characters, and `CLIENT_ORIGIN=http://localhost:5173`. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_DEMO_PASSWORD` in `server\.env`; use unique development-only passwords at least 12 characters long. `VITE_API_URL` defaults to `http://localhost:5000`.

Seed a development database and start both apps:

```powershell
npm run seed -w server
npm run dev
```

Open `http://localhost:5173`. Development seed accounts are:

- Administrator: the email supplied as `SEED_ADMIN_EMAIL`
- Student: `demo.student@labpulse.local`
- Technician: `demo.technician@labpulse.local`
- Lab assistant: `demo.assistant@labpulse.local`

The three demo roles use the `SEED_DEMO_PASSWORD` value. No password is committed. The seed script refuses to run when `NODE_ENV=production`; do not seed public deployments.

## Checks

```powershell
npm run build
npm test
npm run lint
```

`GET http://localhost:5000/health` reports API and current MongoDB connection status. The API cannot start without `MONGODB_URI` and a valid `JWT_SECRET`.

## API outline

Authenticated routes use `Authorization: Bearer <JWT>`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Sign in (`portal`: `user` \| `admin`) |
| `POST` | `/api/auth/register` | Register a new campus user account (`STUDENT` role, no auto-login) |
| `GET` | `/api/auth/me` | Current account |
| `PATCH` | `/api/auth/profile` | Update the authenticated user's display name |
| `PATCH` | `/api/auth/password` | Change the authenticated user's password after verifying the current password |
| `GET`, `PATCH` | `/api/site` | Read public Home/About/Contact copy; update website copy (admin only) |
| `POST`, `GET`, `PATCH`, `DELETE` | `/api/contact` | Submit public Contact Us inquiry; view/resolve/delete inquiries (admin only) |
| `GET` | `/api/labs` | Active laboratories |
| `GET` | `/api/labs/manage` | All laboratories, including inactive (admin only) |
| `GET` | `/api/fault-categories` | Active fault categories |
| `GET` | `/api/fault-categories/manage` | All fault categories, including inactive (admin only) |
| `POST`, `DELETE` | `/api/fault-categories` | Add or delete a fault category (admin only) |
| `PATCH` | `/api/fault-categories/:id/active` | Activate/deactivate a category (admin only) |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/equipment` | Browse/create/edit/delete equipment; state changes remain workflow-controlled |
| `GET`, `POST`, `DELETE` | `/api/issues` | Role-scoped tickets / report a fault / admin ticket deletion |
| `GET` | `/api/issues/my-work` | View the authenticated technician's assigned tickets (technician only; optional `page`, `limit`, and `status`) |
| `GET` | `/api/issues/export.csv` | Download up to 10,000 tickets as CSV (admin only; optional `status` and `labId` filters) |
| `GET` | `/api/audit-logs` | View paginated ticket audit events (admin only; optional `page`, `limit`, and `action`) |
| `GET` | `/api/verification-history` | View paginated approval/return decisions (lab assistant/admin; optional `page`, `limit`, and `outcome`) |
| `GET` | `/api/issues/:id` | Authorized ticket with status history |
| `POST` | `/api/issues/:id/claim` | Technician claims an unassigned ticket |
| `POST` | `/api/issues/:id/start-repair` | Assigned technician begins repair |
| `POST` | `/api/issues/:id/submit-repair` | Add diagnosis/action and request verification |
| `POST` | `/api/issues/:id/verify` | Lab assistant/admin approves or returns repair |
| `GET` | `/api/analytics/summary` | Role-scoped analytics based on stored records |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/labs` | Admin lab management |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/users` | Admin account management |
| `PATCH` | `/api/users/:id/password` | Set another account's temporary password (admin only) |
| `GET` | `/health` | API/database health |

Errors use `{ "success": false, "message": "..." }`; successful responses use `{ "success": true, "data": ... }`.

## Architecture and project status

See [docs/architecture.md](./docs/architecture.md), [docs/workflow.md](./docs/workflow.md), [docs/api.md](./docs/api.md), and [database/README.md](./database/README.md) for the 9-question project framing, state machines, ER diagram, REST API specification, CSV templates, and test evidence.

## Deployment

`render.yaml` defines both the Render API web service and the static React frontend. To deploy both from the same GitHub repository:

1. Provision MongoDB Atlas with a dedicated database user and network access restricted to the backend host.
2. Push the repository to GitHub. Do not commit `server/.env`, `client/.env`, or any credentials.
3. In Render, create a Blueprint from the repository root and use `render.yaml` to create both services. The frontend build installs from the npm-workspace root and publishes `client/dist`.
4. Set the API service's `MONGODB_URI` to the Atlas connection string and keep `JWT_SECRET` private. Set `CLIENT_ORIGIN` to the exact deployed frontend origin (for example, `https://labpulse-frontend.onrender.com`, with no trailing slash).
5. Set the static frontend's `VITE_API_URL` to the API service's origin (for example, `https://labpulse-api.onrender.com`, with no `/api` suffix), then deploy/redeploy the frontend so Vite includes that URL in its build.
6. Confirm the API health check at `/health`, then test sign-in and the complete repair/verification workflow on the deployed frontend.
7. Before opening the API publicly, create the first production administrator using a one-off local command connected to the production database. Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (16+ characters), and the production `MONGODB_URI` in an uncommitted local `server\.env`, then run `npm run bootstrap-admin -w server` with `NODE_ENV=production`. The script refuses to run if an active administrator or any account matching the bootstrap email already exists, and does not create sample users/tickets. Remove the bootstrap values from the local environment immediately afterward.
8. Create remaining production accounts through the authenticated admin UI; do not use development demo users.

Before deploying, run the local preflight script with production connection values set in `server/.env`:

```powershell
npm run deployment-preflight -w server
```

The script validates required secrets, MongoDB URI format, and exact frontend origins, and confirms the database connection. It never prints the secret values.

No live URL or production database connection is claimed: deployment requires provider authorization, configured secrets, and a live end-to-end verification.

## Final repository status

The LabPulse implementation is complete for the local codebase: authentication, role controls, repair workflow, ticket histories, account administration, reports, exports, audit views, profile settings, responsive UI, and deployment configuration are implemented. The repository is ready for provider setup, but live production deployment remains pending MongoDB Atlas network/TLS access and Render account authorization.
