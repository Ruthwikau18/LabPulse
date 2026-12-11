# LabPulse REST API Documentation

All API responses follow a consistent envelope:
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "message": "..." }`

Protected endpoints require `Authorization: Bearer <JWT>`.

## Health

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns `200` when MongoDB is connected or `503` when disconnected |

## Authentication & Profile (`/api/auth`)

| Method | Endpoint | Auth | Body / Params | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public (rate-limited: 15 req / 15m) | `{ email, password, portal? }` (`user` \| `admin`) | Verify credentials for the selected portal and issue 8h JWT |
| `POST` | `/api/auth/register` | Public (rate-limited: 20 req / 15m) | `{ name, email, password, confirmPassword }` | Register a new campus user (`STUDENT` role) without auto-login |
| `POST` | `/api/auth/logout` | Authenticated | — | Acknowledge sign-out |
| `GET` | `/api/auth/me` | Authenticated | — | Return current user profile |
| `PATCH` | `/api/auth/profile` | Authenticated | `{ name }` | Update own display name |
| `PATCH` | `/api/auth/password` | Authenticated | `{ currentPassword, newPassword, confirmPassword }` | Change password after verifying current password |

## Fault Tickets & Workflow (`/api/issues`)

| Method | Endpoint | Roles | Query / Body | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/issues` | All authenticated (role-scoped) | `page`, `limit`, `status`, `priority`, `labId`, `search`, `sort` (`updated`/`newest`/`oldest`/`priority`), `scope` (`all`/`queue`/`assigned`) | List role-permitted tickets |
| `GET` | `/api/issues/my-work` | `TECHNICIAN` | `page`, `limit`, `status` | Technician's assigned tickets |
| `GET` | `/api/issues/export.csv` | `ADMIN` | `status`, `priority`, `labId` | Download CSV export (formula-escaped, max 10,000 rows) |
| `POST` | `/api/issues` | `STUDENT`, `ADMIN` | JSON or `multipart/form-data`: `labId`, `equipmentId`, `categoryId`, `priority` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `description`, optional `image` (JPG/PNG/WebP ≤ 3 MB) | Atomically mark equipment `FAULTY` and create stamped ticket |
| `GET` | `/api/issues/:id` | Permitted viewers | — | Full ticket detail, chronological `history`, `repairs`, `verifications` |
| `GET` | `/api/issues/:id/attachment` | Permitted viewers | — | Stream uploaded fault image securely (no public file URL) |
| `POST` | `/api/issues/:id/claim` | `TECHNICIAN` | — | Atomically claim unassigned `REPORTED` ticket (`REPORTED → ACKNOWLEDGED`) |
| `POST` | `/api/issues/:id/start-repair` | Assigned `TECHNICIAN` | — | Move ticket & equipment to `UNDER_REPAIR` |
| `POST` | `/api/issues/:id/submit-repair` | Assigned `TECHNICIAN` | `{ diagnosis, action }` | Record repair notes & move to `REPAIR_COMPLETED_PENDING_VERIFICATION` / `PENDING_VERIFICATION` |
| `POST` | `/api/issues/:id/verify` | `LAB_ASSISTANT`, `ADMIN` (never the assigned technician) | `{ approved, reason? }` | Approve (`VERIFIED` + `AVAILABLE`) or reject with mandatory reason (`UNDER_REPAIR`) |

| `DELETE` | `/api/issues/:id` | `ADMIN` | — | Delete ticket, history, and attachment; restore equipment if open |

## Public Site & Contact (`/api`)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/site` | Public | Public Home, About, Contact Us copy and aggregate lab counts |
| `PATCH` | `/api/site` | `ADMIN` | Update public Home, About, and Contact Us content |
| `POST` | `/api/contact` | Public (rate-limited) | Submit a Contact Us inquiry |
| `GET` | `/api/contact` | `ADMIN` | View submitted Contact Us inquiries |
| `PATCH` | `/api/contact/:id` | `ADMIN` | Update inquiry status (`NEW` \| `RESOLVED`) |
| `DELETE` | `/api/contact/:id` | `ADMIN` | Delete inquiry |

| Method | Endpoint | Roles | Query / Body | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/labs` | Authenticated | — | Active laboratories |
| `GET` | `/api/labs/manage` | `ADMIN` | — | All laboratories including inactive |
| `POST` | `/api/labs` | `ADMIN` | `{ name, code, building? }` | Create laboratory |
| `PATCH` | `/api/labs/:id` | `ADMIN` | `{ name?, code?, building?, active? }` | Update or deactivate laboratory |
| `GET` | `/api/fault-categories` | Authenticated | — | Active fault categories |
| `GET` | `/api/fault-categories/manage` | `ADMIN` | — | All fault categories |
| `POST` | `/api/fault-categories` | `ADMIN` | `{ name }` | Add fault category |
| `PATCH` | `/api/fault-categories/:id/active` | `ADMIN` | `{ active }` | Activate or deactivate category |
| `GET` | `/api/equipment` | Authenticated | `status`, `labId`, `search`, `sort`, `page`, `limit` | Browse equipment availability |
| `POST` | `/api/equipment` | `ADMIN` | `{ name, assetTag, type?, labId }` | Register new asset (`AVAILABLE`) |
| `PATCH` | `/api/equipment/:id` | `ADMIN` | `{ name?, assetTag?, type?, labId?, notes? }` | Edit asset metadata (rejects manual `status` override) |
| `GET` | `/api/equipment/template.csv` | `ADMIN` | — | Download equipment CSV import template |
| `POST` | `/api/equipment/import` | `ADMIN` | `multipart/form-data` (`file`) or `{ csv }` | Bulk-import up to 500 equipment rows by `labCode` |

## Analytics, Users, Audit Logs & Verification History

| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/analytics/summary` | Authenticated (role-scoped; optional `labId` for `ADMIN`/`LAB_ASSISTANT`) | Total/open faults, average resolution & downtime hours, repeat faults (`equipment + category`), top downtime assets, priority & weekly trends, lab health |
| `GET` | `/api/verification-history` | `LAB_ASSISTANT`, `ADMIN` | Paginated verification decisions (`outcome=approved|returned`) |
| `GET` | `/api/audit-logs` | `ADMIN` | Paginated audit trail (`action` filter, actor & ticket links) |
| `GET` | `/api/users` | `ADMIN` | List user accounts |
| `POST` | `/api/users` | `ADMIN` | Create user account (password ≥ 12 chars, bcrypt hashed) |
| `PATCH` | `/api/users/:id` | `ADMIN` | Edit name, email, role (protects last active admin) |
| `PATCH` | `/api/users/:id/active` | `ADMIN` | Activate/deactivate account (cannot self-deactivate or disable last admin) |
| `PATCH` | `/api/users/:id/password` | `ADMIN` | Set temporary password for another account |
