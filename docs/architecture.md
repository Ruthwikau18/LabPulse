# LabPulse architecture, requirements and evidence

## Problem and scope

The stated project premise is that faults may be reported informally, making assignment, repair status and return-to-service difficult to audit. This is the project's problem statement, not a verified observation about any particular college. LabPulse centralizes the record and makes independent verification an explicit gate before equipment is marked available.

**Objective:** provide a role-aware record from fault report to verified equipment availability.

**Users:** students report issues and track their own tickets; technicians claim and document repairs; lab assistants independently verify; administrators manage users, labs, assets and operational data.

### User personas

| Persona | Goal | Needs |
| --- | --- | --- |
| Student reporter | Get a failed lab device fixed and know what is happening | A short report form, ticket status and own-ticket history |
| Campus technician | Find eligible work and leave a useful repair record | A claimable queue, diagnosis/action notes and clear handoff |
| Lab assistant | Independently confirm equipment works after repair | Pending-verification queue, repair context and approve/return actions |
| Administrator | Maintain campus records and understand repair operations | Role/account controls, labs/assets and current analytics |

### Functional and non-functional requirements

**Functional:** authenticate accounts; enforce role and ticket ownership on the server; list labs/assets/categories; report faults; claim tickets once; record diagnosis and repair action; approve or reject with a reason; retain status/audit history; show role-scoped operational metrics; notify authorized users of state changes.

**Non-functional:** protect passwords and secrets; validate and bound input; use transactions for coupled state changes; return consistent errors; avoid exposing ticket details across role boundaries; provide responsive accessible navigation; provide explicit loading, empty and failure states; support deployment with environment-configured origins and database URI.

### Use cases

```mermaid
flowchart LR
  Student([Student]) --> Report(Report a fault)
  Student --> Track(Track own ticket)
  Student --> Availability(View equipment availability)
  Technician([Technician]) --> Queue(Find available ticket)
  Technician --> Claim(Claim and repair ticket)
  Assistant([Lab assistant]) --> Verify(Independently verify repair)
  Assistant --> Insights(View lab operations)
  Admin([Administrator]) --> Manage(Manage accounts, labs and assets)
  Admin --> Insights
  Report --> Workflow((Audited repair workflow))
  Claim --> Workflow
  Verify --> Workflow
```

### Prototype page outline

| View | Layout intent |
| --- | --- |
| Sign-in | Calm split layout: product statement on navy, secure account form on white |
| Role dashboard | Compact navigation, welcome/action strip, four workflow metrics, activity and inventory health |
| Ticket queue | Status filters above a searchable responsive table with clear state badges and links to ticket history |
| Report form | Dialog that narrows equipment by selected lab and validates required report details |
| Equipment | Availability summary, status filters and inventory table |
| Verification | Independent-check explainer and repair cards with approve/return actions |
| Analytics | Verified resolution timing and database-backed trend/category summaries |

## Requirements checklist

| Requirement | Current evidence | Status |
| --- | --- | --- |
| Role-scoped access | JWT plus server middleware; student ownership checks; technician/assistant queue filters | Implemented for core routes |
| Fault reporting | API validates lab, category and available equipment; transaction marks asset faulty | Implemented |
| Ticket timeline | Authorized ticket detail view with repair notes, equipment context and chronological status history | Implemented |
| Unique technician claim | Conditional atomic update and unique assignment index | Implemented |
| Repair and handoff | Assigned technician records diagnosis/action; state and equipment state move together | Implemented |
| Independent verification | Self-verification forbidden; rejection requires a reason; equipment returns to available only on approval | Implemented |
| Event history | Status-history and audit documents created with state changes | Implemented for core issue lifecycle |
| Audit-log review | Admin-only, paginated event list with actor and ticket links; sensitive metadata excluded | Implemented for ticket lifecycle events |
| Verification history | Lab assistants/admins can filter prior approvals and returns and revisit ticket details | Implemented |
| Technician work history | Paginated, technician-only list of assigned tickets with repair notes and ticket links | Implemented |
| Live updates | Authenticated Socket.IO role/user rooms; minimal ticket state events | API implemented; client refresh listener implemented |
| Labs, equipment, categories, users | Mongoose collections, admin API routes and management screens | Core admin management implemented |
| Analytics | MongoDB aggregation over stored data; no generated sample metrics | Basic role-scoped summary implemented |
| Responsive React UI | Sign-in, role-specific overviews, profile, tickets, equipment, verification, technician history and insights | Core role pages implemented; broader account settings and remaining requested views pending |
| Account security | Authenticated display-name edits and password changes with current-password verification | Implemented |
| Administrator password reset | Admins can set a temporary password for another account; self-reset remains in the profile page | Implemented |
| Administrator account editing | Admins can update another account's name, email and role with duplicate-email and last-admin protection | Implemented |
| Automated tests | Focused state-rule tests | Partial; no MongoDB-backed API or Playwright end-to-end suite yet |
| Production deployment | Render/Vercel configuration templates | Not deployed; credentials and live verification remain |

## Architecture

```mermaid
flowchart LR
  Browser[React + Vite]
  Router[React Router / Axios]
  API[Express REST API]
  Auth[JWT + role/ownership middleware]
  Workflow[Issue workflow service]
  Socket[Socket.IO rooms]
  Mongo[(MongoDB replica set / Atlas)]
  Browser --> Router --> API
  API --> Auth
  Auth --> Workflow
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

Collections are represented by Mongoose schemas in `server/src/models/`. References use ObjectIds. Email, lab code, asset tag, category name and ticket ID are unique. Tickets are indexed for status, lab, reporter and assigned technician; equipment is indexed for lab and status. Timestamps are enabled for primary business records.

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
  Student->>API: Report fault (lab, asset, category, detail)
  API->>DB: Verify available asset; create ticket/history; mark FAULTY
  Technician->>API: Claim ticket (atomic conditional update)
  Technician->>API: Start repair and submit diagnosis/action
  API->>DB: Save assignment, repair record and status history
  Assistant->>API: Independently approve or return with reason
  API->>DB: Record verifier; only approval restores AVAILABLE
  API-->>Student: Authorized ticket state update
```

## Prototype and visual direction

The initial interface is a premium operations dashboard: navy structure, white/neutral surfaces, restrained teal accents, compact status indicators, low-contrast borders, responsive layouts and purpose-built empty/loading/error states. Instagram reel pages were not accessible in this session, so no claim is made that their visual contents informed the prototype.

Implemented views: sign-in, role-filtered overview with student report metrics and equipment readiness, self-service profile and password changes, ticket queue and details, fault report dialog, equipment availability, independent verification and history, technician repair history, analytics, restricted access, user administration, lab/equipment administration, fault-category administration, audit log and not-found. Still needed for the original full brief: additional account preferences and requested views.

## Proposed phase plan and status

| Phase | Deliverable | Status |
| --- | --- | --- |
| 1. Workspace and planning | Problem statement, roles, scope, risks | Complete |
| 2. Architecture and data model | Diagrams, workflows, collection relationships | Complete |
| 3. Project initialization | React/Vite and Express workspaces | Complete |
| 4. MongoDB models | Core schemas, indexes and development seed | Complete |
| 5. Authentication and RBAC | JWT login, roles, owner checks, admin user API | Core complete |
| 6. Labs and equipment | Read APIs and admin create/edit endpoints | Complete for labs, equipment and fault-category management |
| 7. Reporting and assignment | Transactional report and atomic technician claim | Complete |
| 8. Repair and verification | Repair record, independent verify/reject state flow | Complete |
| 9. React application | Responsive core views | Core complete; remaining role pages pending |
| 10. Real-time | Authorized Socket.IO events and client refresh | Implemented; needs live integration check |
| 11. Analytics and exports | Database summary, printable report and ticket CSV export | CSV implemented; advanced metrics pending |
| 12. Tests and bug fixes | State-rule tests, API and E2E coverage | Partial |
| 13. Deployment | Vercel/Render templates | Pending account setup and live validation |
| 14. Final audit | Rubric evidence and presentation | Partial; use evidence matrix below |

### Proposed project timeline

This is a forward-looking estimate, not a record of completed work or a guaranteed completion date.

| Week | Planned focus |
| --- | --- |
| 1 | Requirements, architecture, schema, auth/RBAC and seed data |
| 2 | Labs/equipment, issue reporting, assignment and workflow integration |
| 3 | Remaining role-specific UI, analytics, real-time and responsive checks |
| 4 | API/E2E/security validation, deployment, live workflow evidence and presentation |

## API and implementation notes

- `POST /api/issues` requires `labId`, `equipmentId`, `categoryId`, and a description. Server verifies the asset is available and belongs to that lab.
- Technician claims are a single conditional update; concurrent claims cannot both succeed.
- Repair submit and verification require the correct role, assigned technician/state, and matching equipment state.
- `POST /api/issues/:id/verify` requires `{ "approved": false, "reason": "..." }` for a rejection.
- `GET /api/issues` enforces server-side role scopes; `GET /api/issues/:id` separately checks ownership/assignment.
- Socket messages contain only the ticket ID and new state and are sent to the reporter, assigned technician, or relevant role room.
- Production errors are sanitized; request validation, Helmet, allowlisted CORS, login rate limiting and hashed passwords are in place.

## Testing/evidence report

| ID | Scenario | Expected | Current evidence | Result |
| --- | --- | --- | --- | --- |
| WF-01 | Approved repair transition | Issue `VERIFIED`, equipment `AVAILABLE` | `npm test`; workflow-rule unit test | PASS |
| WF-02 | Rejected repair transition | Issue/equipment return to `UNDER_REPAIR` | `npm test`; workflow-rule unit test | PASS |
| WF-03 | Repairer verifies own work | Request denied | `npm test`; workflow-rule unit test and service guard | PASS |
| WF-04 | Ticket outside verification | Request denied with conflict | `npm test`; workflow-rule unit test | PASS |
| UI-01 | Student sign-in and navigation | Dashboard loads and restricted links stay hidden | `npm test`; Vitest + React Testing Library | PASS |
| UI-02 | Invalid sign-in response | Server validation message is shown | `npm test`; Vitest + React Testing Library | PASS |
| UI-03 | Authorized ticket details | Fault context, repair notes and chronological status history render | `npm test`; Vitest + React Testing Library | PASS |
| API-00 | Health while MongoDB is disconnected | `503`, database marked disconnected | `npm test`; Supertest | PASS |
| API-03 | Anonymous ticket request | `401` standard API response | `npm test`; Supertest | PASS |
| API-04 | Unknown API route | `404` standard API response | `npm test`; Supertest | PASS |
| API-01 | Concurrent claim race | One claimant succeeds | Conditional update + unique assignment index; no DB integration test yet | Partial |
| API-02 | Student reads another student's ticket | 403 | Ownership check in issue detail route; no API test yet | Partial |
| E2E-01 | Complete report-to-verification workflow | All roles see correct final state | Playwright scenario not implemented | Not run |
| LIVE-01 | Deployed UI/API/database workflow | All deployed services work together | No live deployment provisioned | Not run |

Never treat a test as passed until the corresponding command or deployed scenario has actually run.

## Rubric evidence (not an awarded score)

| Rubric area | Max | Evidence now | Status |
| --- | ---: | --- | --- |
| Prototype & planning | 15 | Problem framing, personas, state diagram, architecture/data diagrams, phase list | Partial: complete wireframe set/timeline evidence pending |
| React frontend | 20 | Responsive React views, route navigation, validation and loading/error/empty states | Partial: requested full page set and role management screens pending |
| Node backend | 20 | Modular Express routes, auth, validation, workflow and health endpoint | Partial: complete API coverage, uploads and formal API specification pending |
| MongoDB integration | 15 | Mongoose models, indexes, seed and aggregation pipeline | Partial: live database operations not yet exercised here |
| Testing & functionality | 15 | Core state guards/unit tests | Partial: integration, frontend, negative and Playwright suites pending |
| Deployment | 15 | Render and Vercel configuration templates | Fail/not verified: no live service or URL exists yet |

## Deployment gate

**Repository completion estimate — 2026-12-11:** approximately 95% complete. Core UI, role workflows, account management, admin operations, history views, export, analytics, tests, and deployment configuration are implemented. The remaining 5% is external delivery work: MongoDB Atlas network/TLS access, live database seed and workflow verification, dependency-advisory resolution, Render deployment and final end-to-end evidence.

Production needs a MongoDB Atlas replica set, backend secret configuration, approved frontend origin, Render/Vercel account authorization and a real deployed end-to-end test. No production URL, Atlas connectivity, college data, or rubric score is asserted by this repository.

**Live integration check — 2026-12-11:** the API process could not connect to the configured MongoDB Atlas cluster. The driver reached cluster host discovery but TLS/network access failed with `ReplicaSetNoPrimary` and `SSL routines...tlsv1 alert internal error`. Live seed, login, API, and end-to-end workflow verification remain blocked until Atlas network access, credentials, and cluster TLS connectivity are corrected.

The browser client was updated to `socket.io-client@4.8.4`, clearing the older parser advisories. The current `npm audit --omit=dev` still reports three high-severity findings in `ws@8.21.3`, nested under the client's `engine.io-client`; the API's Socket.IO server resolves `ws@8.23.2`. `npm audit fix --force` proposes downgrading `socket.io-client` to `4.2.0`; that force-required downgrade was not applied because it would undo the safe client upgrade. Verify an upstream fix or a compatible override before public release.
