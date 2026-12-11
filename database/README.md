# LabPulse Database Schema & CSV Templates

LabPulse uses **MongoDB** (via Mongoose ODM) with a replica set / MongoDB Atlas cluster to support atomic multi-document transactions across coupled issue and equipment state transitions.

## Collections

1. `users` — Campus accounts (`STUDENT`, `TECHNICIAN`, `LAB_ASSISTANT`, `ADMIN`), bcrypt password hashes (`select: false`), active flag.
2. `labs` — Laboratories with unique uppercase `code` (`CL-01`, `CL-02`), building, and soft-disable `active` flag.
3. `equipment` — Assets linked to `labs`, unique uppercase `assetTag`, workflow-managed `status` (`AVAILABLE`, `FAULTY`, `UNDER_REPAIR`, `PENDING_VERIFICATION`).
4. `faultcategories` — Fault classifications (`Hardware`, `Software`, `Network`, `Power`, `Display`) with `active` flag.
5. `issues` — Reported tickets with unique `ticketId`, `priority` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), optional `attachment` metadata, `status`, `assignedTechnician`, `diagnosis`, `repairAction`, and `verifiedAt`.
6. `issueassignments` — Unique `(issue, technician)` assignment records enforcing single-claim ownership.
7. `repairrecords` — Submitted diagnosis and repair actions per technician attempt.
8. `verificationrecords` — Independent verifier decisions (`approved`, `reason`, `verifiedAt`).
9. `issuestatushistories` — Immutable chronological timeline events (`from`, `to`, `actor`, `note`, `createdAt`).
10. `auditlogs` — System-wide accountable audit trail (`actor`, `action`, `entityType`, `entityId`, `metadata`, `createdAt`).

## Sample CSV Templates (`database/templates/`)

All template files contain **demonstration data only** (not real college inventory):
- `labs-template.csv`: sample lab names, codes, and buildings.
- `equipment-template.csv`: ready to import directly via **Labs & inventory → Import CSV** (`POST /api/equipment/import`) or `GET /api/equipment/template.csv`.
- `fault-categories-template.csv`: sample categories matching the seed script.
