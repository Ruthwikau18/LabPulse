# LabPulse architecture, requirements and evidence

## Problem and scope

The stated project premise is that faults may be reported informally, making assignment, repair status and return-to-service difficult to audit. This is the project's problem statement, not a verified observation about any particular college. LabPulse centralizes the record and makes independent verification an explicit gate before equipment is marked available.

**Objective:** provide a role-aware record from fault report to verified equipment availability.

**Users:** students report issues and track their own tickets; technicians claim and document repairs; lab assistants independently verify; administrators manage users, labs, assets and operational data.

See [docs/workflow.md](./workflow.md) for the complete 9-question project framing and [docs/api.md](./api.md) for the full REST API reference.

### User personas

| Persona | Goal | Needs |
| --- | --- | --- |
| Student reporter | Get a failed lab device fixed and know what is happening | A short report form, ticket status and own-ticket history |
| Campus technician | Find eligible work and leave a useful repair record | A claimable queue, diagnosis/action notes and clear handoff |
| Lab assistant | Independently confirm equipment works after repair | Pending-verification queue, repair context and approve/return actions |
| Administrator | Maintain campus records and understand repair operations | Role/account controls, labs/assets, CSV import/export and analytics |

### Functional and non-functional requirements

**Functional:** authenticate accounts; enforce role and ticket ownership on the server; list labs/assets/categories; report faults with priority and optional image upload; claim tickets once; record diagnosis and repair action; approve or reject with a reason; retain status/audit history; show role-scoped operational metrics including downtime and repeat faults; notify authorized users of state changes in real time.

**Non-functional:** protect passwords and secrets; validate and bound input; protect uploaded attachments from unauthorized access; use transactions for coupled state changes; return consistent errors; avoid exposing ticket details across role boundaries; provide responsive accessible navigation; provide explicit loading, empty and failure states; support deployment with environment-configured origins and database URI.

### Use cases

```mermaid
flowchart LR
  Student([Student]) --> Report(Report a fault + photo)
  Student --> Track(Track own ticket)
  Student --> Availability(View equipment availability)
  Technician([Technician]) --> Queue(Find available ticket)
  Technician --> Claim(Claim and repair ticket)
  Assistant([Lab assistant]) --> Verify(Independently verify repair)
  Assistant --> Insights(View lab operations)
  Admin([Administrator]) --> Manage(Manage accounts, labs, assets & CSV import)
  Admin --> Insights
  Report --> Workflow((Audited repair workflow))
  Claim --> Workflow
  Verify --> Workflow
```

### Prototype page outline (16 Implemented Views)

| # | View / Route | Layout intent |
| --- | --- | --- |
| 1 | Login (`/login`) | Calm split layout: product statement on navy, secure account form on white |
| 2–4 | Role Dashboards (`/`) | Student, Technician, Lab Assistant, and Admin overviews with role-scoped KPIs, 7-day trend, lab health, and recent tickets |
| 5 | Submit Fault (`/report` + Modal) | Laboratory, available equipment, category, priority selector, description, and optional Multer image upload with receipt |
| 6 | Ticket Queue & My Issues (`/issues`) | Role-scoped list with search, status tabs, technician queue/assigned scope, priority filter, sort order, pagination, and Admin CSV export |
| 7 | Issue Detail & Timeline (`/issues/:id`) | Fault details, priority badge, protected image attachment preview, repair notes, verification log, inline workflow actions, and chronological timeline |
| 8 | Equipment Availability (`/equipment`) | Availability summary, lab filter, status tabs, sort selector, and quick "Report fault" action |
| 9 | Repair Details & Completion (`/my-work` + Modal) | Technician assigned ticket workspace with inline start/submit repair actions and history |
| 10 | Verification Dashboard (`/verification`) | Independent-check explainer, pending verification cards with approve/return-with-reason actions, and verification history |
| 11 | Equipment Inventory (`/manage-inventory`) | Summary cards, labs table, equipment table, add/edit modals, and CSV bulk import + template download |
| 12 | Lab Management (`/labs`) | Dedicated laboratory directory for adding, editing, and activating/deactivating rooms |
| 13 | Fault Categories (`/categories`) | Category directory for adding, filtering, and activating/deactivating categories |
| 14 | User & Role Management (`/users`) | Account directory with create, edit role/identity, reset password, deactivate/reactivate, and last-admin protection |
| 15 | Analytics & Reports (`/analytics`) | Total/open faults, average resolution time, total/per-asset downtime, repeat faults (`equipment + category`), Recharts activity & priority charts, print, and CSV export |
| 16 | Profile & Settings (`/profile`, `/settings`) | Self-service display name, current-password-verified password rotation, and workspace display preferences |

## Requirements checklist

| Requirement | Current evidence | Status |
| --- | --- | --- |
| Role-scoped access | JWT plus server middleware; student ownership checks; technician/assistant queue filters | Implemented |
| Fault reporting | API validates lab, category, priority, optional Multer image upload (JPG/PNG/WebP ≤ 3 MB), and available equipment; transaction marks asset faulty | Implemented |
| Ticket timeline & attachments | Authorized ticket detail view with repair notes, verification log, protected image preview, inline actions, and chronological status history | Implemented |
| Unique technician claim | Conditional atomic update and unique assignment index | Implemented |
| Repair and handoff | Assigned technician records diagnosis/action; state and equipment state move together | Implemented |
| Independent verification | Self-verification forbidden; rejection requires a reason; equipment returns to available only on approval | Implemented |
| Event history | Status-history and audit documents created with state changes | Implemented |
| Audit-log review | Admin-only, paginated event list with actor and record links | Implemented |
| Verification history | Lab assistants/admins can filter prior approvals and returns and revisit ticket details | Implemented |
| Technician work history | Paginated, technician-only list of assigned tickets with inline repair actions and ticket links | Implemented |
| Live updates | Authenticated Socket.IO role/user rooms; live notification bell popover with unread count and ticket links | Implemented |
| Labs, equipment, categories, users | Mongoose collections, admin API routes, `/labs` & `/manage-inventory`, CSV import & templates | Implemented |
| Analytics | MongoDB aggregation over stored records: total/open faults, avg resolution time, equipment downtime, repeat faults, priority & weekly trends | Implemented |
| Responsive React UI | All 16 requested pages with loading, empty, validation, and error states across desktop, tablet, and mobile | Implemented |
| Account security | Authenticated display-name edits, password rotation, admin password resets, last-admin protection | Implemented |
| Automated tests | Backend workflow, RBAC, CSV, upload validation & Supertest suites + frontend Vitest/RTL suites | Implemented |
| Production deployment | Render/Vercel configuration templates (`render.yaml`, `client/vercel.json`) and preflight check | Ready for provider deployment |

## Architecture

```mermaid
flowchart LR
  Browser[React + Vite]
  Router[React Router / Axios]
  API[Express REST API]
  Auth[JWT + role/ownership middleware]
  Upload[Multer image & CSV validation]
  Workflow[Issue workflow service]
  Socket[Socket.IO rooms]
  Mongo[(MongoDB replica set / Atlas)]
  Browser --> Router --> API
  API --> Auth --> Upload --> Workflow
  Workflow --> Mongo
  Workflow --> Socket
  Socket --> Browser
```

The client treats the server as authoritative. State transitions use conditional MongoDB writes inside transactions. Atlas or another MongoDB replica set is required for these transitions.

## Data model

```mermaid
erDiagram
  USER ||--o{ ISSUE : reports
  USER ||--o{ ISSUE_ASSIGNMENT : claims
  USER ||--o{ REPAIR_RECORD : performs
  USER ||--o{ VERIFICATION_RECORD : verifies
  LAB ||--o{ EQUIPMENT : contains
  LAB ||--o{ ISSUE : receives
  EQUIPMENT ||--o{ ISSUE : concerns
  FAULT_CATEGORY ||--o{ ISSUE : classifies
  ISSUE ||--o{ ISSUE_ASSIGNMENT : has
  ISSUE ||--o{ REPAIR_RECORD : documents
  ISSUE ||--o{ VERIFICATION_RECORD : checks
  ISSUE ||--o{ ISSUE_STATUS_HISTORY : tracks
  USER ||--o{ AUDIT_LOG : acts
```

Collections are represented by Mongoose schemas in `server/src/models/`. References use ObjectIds. Email, lab code, asset tag, category name and ticket ID are unique. Tickets are indexed for status, priority, lab, reporter, assigned technician and `(equipment, category)`; equipment is indexed for lab and status. Timestamps are enabled for primary business records.

### State flow

```mermaid
stateDiagram-v2
  [*] --> REPORTED
  REPORTED --> ACKNOWLEDGED: technician claims
  ACKNOWLEDGED --> UNDER_REPAIR: assigned technician starts
  UNDER_REPAIR --> REPAIR_COMPLETED_PENDING_VERIFICATION: repair submitted
  REPAIR_COMPLETED_PENDING_VERIFICATION --> VERIFIED: independent approval
  REPAIR_COMPLETED_PENDING_VERIFICATION --> UNDER_REPAIR: rejected with reason
```

Equipment follows `AVAILABLE → FAULTY → UNDER_REPAIR → PENDING_VERIFICATION → AVAILABLE`. If verification is rejected, equipment returns to `UNDER_REPAIR`. It cannot be made available through the general equipment edit endpoint.

## User workflows

```mermaid
sequenceDiagram
  actor Student
  actor Technician
  actor Assistant as Lab assistant
  participant API
  participant DB as MongoDB
  Student->>API: Report fault (lab, asset, category, priority, detail, optional image)
  API->>DB: Verify available asset; create ticket/history; mark FAULTY
  Technician->>API: Claim ticket (atomic conditional update)
  Technician->>API: Start repair and submit diagnosis/action
  API->>DB: Save assignment, repair record and status history
  Assistant->>API: Independently approve or return with reason
  API->>DB: Record verifier; only approval restores AVAILABLE
  API-->>Student: Authorized ticket state update via Socket.IO
```

## Testing/evidence report

| ID | Scenario | Expected | Current evidence | Result |
| --- | --- | --- | --- | --- |
| WF-01 | Approved repair transition | Issue `VERIFIED`, equipment `AVAILABLE` | `npm test -w server`; workflow-rule unit test | PASS |
| WF-02 | Rejected repair transition | Issue/equipment return to `UNDER_REPAIR` | `npm test -w server`; workflow-rule unit test | PASS |
| WF-03 | Repairer verifies own work | Request denied (`403`) | `npm test -w server`; workflow-rule unit test and service guard | PASS |
| WF-04 | Ticket outside verification | Request denied with conflict (`409`) | `npm test -w server`; workflow-rule unit test | PASS |
| WF-05 | Role & ticket visibility guard | Student/Technician/Assistant visibility boundaries enforced | `npm test -w server`; `canViewIssue` unit test | PASS |
| API-00 | Health while MongoDB is disconnected | `503`, database marked disconnected | `npm test -w server`; Supertest | PASS |
| API-01 | Student reads another student's ticket or attachment | `403` Forbidden | `npm test -w server`; Supertest | PASS |
| API-02 | Student accesses admin endpoints / CSV import / export | `403` Forbidden | `npm test -w server`; Supertest | PASS |
| API-03 | Technician tries to verify a repair | `403` Forbidden | `npm test -w server`; Supertest | PASS |
| API-04 | Priority enum & Multer file type validation | `400` Bad Request for invalid priority or `.txt` upload | `npm test -w server`; Supertest | PASS |
| API-05 | Equipment CSV template & import validation | Template returns CSV; malformed CSV rejected (`400`) | `npm test -w server`; Supertest | PASS |
| UI-01..18 | Sign-in, RBAC nav, user/lab/equipment/category CRUD, CSV export, audit log, verification, report w/ priority, downtime & repeat-fault analytics, settings | All rendered & interactive workflows pass | `npm test -w client`; Vitest + React Testing Library | PASS |
| E2E-01 | Complete report-to-verification workflow | All roles see correct final state | Exercised against connected development MongoDB via API | PASS |
| LIVE-01 | Deployed UI/API/database workflow | All deployed services work together | Deploy via `render.yaml` with MongoDB Atlas | Pending live URL setup |

## Rubric evidence (React Full-Stack Project Expo — 100 Marks)

| Rubric area | Max | Implemented evidence |
| --- | ---: | --- |
| Prototype & planning | 15 | 9-question project framing (`docs/workflow.md`), personas, state/architecture/ER/sequence diagrams (`docs/architecture.md`), demo walkthrough (`docs/presentation.md`) |
| React frontend | 20 | 16 responsive pages, navy/white/teal enterprise UI, Recharts activity & priority charts, live Socket.IO notification popover, image preview, CSV import/export, loading/empty/error states |
| Node backend | 20 | Modular Express REST API (`docs/api.md`), JWT auth, RBAC, Multer image & CSV validation, protected attachment endpoint, Socket.IO rooms, `/health` check |
| MongoDB integration | 15 | 10 normalized Mongoose schemas, unique/compound indexes, atomic conditional updates, multi-document transactions, aggregation analytics (downtime + repeat faults), seed & CSV templates |
| Testing & functionality | 15 | Backend unit + Supertest RBAC/validation suites + frontend Vitest/RTL component & workflow suites + `oxlint` + Vite production build |
| Deployment | 15 | `render.yaml` Blueprint (API + static React frontend), `client/vercel.json`, `deployment-preflight` & `bootstrap-admin` scripts, step-by-step Render + Atlas guide in `README.md` |
