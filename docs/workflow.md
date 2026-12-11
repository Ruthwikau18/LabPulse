# LabPulse Project Framing & Workflow Specification

> *"A student logs a faulty lab PC, the server stamps the ticket and locks the workstation's status, a technician claims and repairs it, and an independent lab assistant verifies the fix before the PC returns to service."*

## The 9 Project Questions

| # | Question | LabPulse Answer |
| --- | --- | --- |
| **1** | **Who exactly is the user?** | A 5th-semester student whose lab workstation fails before a practical, a campus technician clearing a repair queue, a lab assistant checking repairs before returning hardware to service, and a faculty/lab administrator overseeing inventory. |
| **2** | **When do they open it?** | Immediately in the lab when hardware fails (on mobile or browser), at the start of a technician shift to claim tickets, or at handoff when a lab assistant checks a repaired unit. |
| **3** | **What is the first action?** | Pick **Lab → Available Equipment → Category → Priority → Description** (+ optional fault photo) and submit. No verbal handoff. |
| **4** | **What changes because of it?** | Equipment atomically transitions `AVAILABLE → FAULTY` (preventing duplicate open tickets), and a unique server-stamped ticket (`LP-YYYYMMDD-XXXXXX`) enters `REPORTED`. Only one technician can claim it (`REPORTED → ACKNOWLEDGED`). |
| **5** | **Who reacts to it?** | A technician claims, starts repair (`UNDER_REPAIR`), and records diagnosis + repair action (`REPAIR_COMPLETED_PENDING_VERIFICATION`). Then an **independent** lab assistant or admin approves (`VERIFIED` + `AVAILABLE`) or returns it with a mandatory reason (`UNDER_REPAIR`). |
| **6** | **What must each role NOT see?** | • **Students** never see other students' private tickets or attachments, nor admin user directories.<br>• **Technicians** see only unassigned `REPORTED` queue tickets and their own assigned tickets — never other technicians' private work or admin settings.<br>• **Lab Assistants** cannot verify a repair they themselves performed (`403` enforced on backend) and cannot access user administration.<br>• **Admins** cannot manually bypass the repair workflow to mark faulty equipment `AVAILABLE` on the equipment edit form. |
| **7** | **Where does day-one data come from?** | Development seed script (`npm run seed -w server`) plus **CSV Inventory Import** (`POST /api/equipment/import` + downloadable template `database/templates/equipment-template.csv`) so an admin can import existing lab asset sheets on day one. |
| **8** | **How do you know it worked?** | Zero verbal *"did anyone fix PC-03?"* messages, zero unverified equipment marked `AVAILABLE`, atomic claim protection under concurrent technician clicks, and measurable downtime + repeat-fault analytics from verified timestamps. |
| **9** | **What are you NOT building?** | No AI/ML diagnostics, no biometric attendance, no payment processing, no live chat, no GPS tracking, and no native mobile app. |

## Coupled State Machine

### Ticket Status Lifecycle
```text
REPORTED
  └─(Technician claims atomically)─▶ ACKNOWLEDGED
        └─(Assigned technician starts)─▶ UNDER_REPAIR
              └─(Diagnosis + action submitted)─▶ REPAIR_COMPLETED_PENDING_VERIFICATION
                    ├─(Independent verifier approves)─▶ VERIFIED
                    └─(Independent verifier rejects w/ reason)─▶ UNDER_REPAIR
```

### Equipment Status Lifecycle (Workflow-Locked)
```text
AVAILABLE ─(Issue reported)─▶ FAULTY ─(Repair started)─▶ UNDER_REPAIR ─(Repair submitted)─▶ PENDING_VERIFICATION
    ▲                                                                                            │
    └───────────────────────────(Independent verification approved)──────────────────────────────┘
```
If verification is rejected, equipment returns to `UNDER_REPAIR` and cannot become `AVAILABLE` through manual edits.

## Role Visibility & Permission Matrix

| Capability | Student | Technician | Lab Assistant | Admin |
| --- | :---: | :---: | :---: | :---: |
| Submit fault report (+ optional photo) | Own | — | — | Yes |
| View own tickets & attachments | Own only | — | — | All |
| View claimable queue (`REPORTED`) & assigned repairs | — | Yes | — | All |
| Claim / Start / Submit repair | — | Yes | — | — |
| Independent Verify / Reject repair | — | — | Yes (not own) | Yes (not own) |
| View Equipment Availability | Yes | Yes | Yes | Yes |
| Manage Labs, Equipment, CSV Import, Categories, Users, Audit Logs | — | — | — | Yes |
| View Role-Scoped Analytics & Downtime/Repeat Faults | Own summary | Queue summary | Operations | Full + CSV export |
