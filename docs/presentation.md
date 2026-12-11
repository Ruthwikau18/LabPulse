# LabPulse demonstration preparation

This is a proposed 5–7 minute walkthrough. Run it against a configured local replica set or a verified deployment; use only the local sample accounts outside production.

## 5–7 minute walkthrough

1. **Context (30 seconds):** explain the gap between informal fault reports and accountable repair verification.
2. **Student report (60 seconds):** sign in as the sample student, select a lab/device/category, submit a fault and show the generated ticket.
3. **Technician handoff (90 seconds):** sign in as technician, claim the issue, start repair, add diagnosis/action notes and submit it for verification. Open **My repair history** to review assigned work and ticket timelines.
4. **Independent check (60 seconds):** sign in as lab assistant, show the repair record and approve it—or return it with a reason to demonstrate the rejected path. Open verification history to revisit a prior decision and its ticket.
5. **Accountability (60 seconds):** open the ticket detail timeline, show status history and repair notes, then show equipment becoming available only after approval.
6. **Operations and evidence (60 seconds):** show the admin/assistant summary, lab health, analytics, fault-category management, audit log and admin ticket CSV export; briefly describe the MongoDB collections and test results.

Do not present sample seed records as real college records. Do not claim a live deployment or successful end-to-end run until it has been verified.

## Screenshot checklist

- Sign-in at desktop and mobile widths.
- Dashboard with real seeded data and dashboard empty/error states.
- Student dashboard showing personal ticket metrics and per-lab equipment readiness.
- Profile page showing account details and the editable display name.
- Secure password-change form with current-password verification.
- Settings navigation opens the account profile.
- Fault report validation and successful submission.
- Technician queue before and after claim.
- Repair notes form and pending verification state.
- Verification approval and rejection-with-reason.
- Ticket timeline and final equipment availability.
- Admin user, lab, equipment and fault-category management, plus analytics.
- Filtered ticket CSV export from the admin ticket view.
- Admin audit-log events with actor, timestamp and ticket-history links.
- Verification history showing approvals, return reasons and ticket links.
- Technician repair history for the signed-in technician's assigned work.

## Viva prompts

1. Why is verification a separate role/action from repair completion?
2. How does the server prevent two technicians from claiming the same ticket?
3. Why are issue and equipment state updates inside a MongoDB transaction?
4. How are students prevented from reading another student's ticket?
5. What does the application do when repair verification is rejected?
6. Why does the project require MongoDB Atlas or another replica set?
7. Which data is sent over Socket.IO and which users can receive it?
8. How are password hashes, JWT secrets and database credentials handled?
9. How are analytics computed, and what happens when there are no records?
10. Which test evidence is still missing before production deployment?

## Evidence boundary

The repository implements all 16 role-aware views (sign-in, role dashboards, dedicated fault reporting with priority and Multer image upload, ticket queue with server-side filtering/sorting/pagination, ticket details with protected attachment preview and chronological timeline, equipment availability, repair submission, independent verification & history, technician repair history, lab & equipment inventory management with CSV import/template, fault-category management, user & role administration, audit log, analytics with downtime & repeat faults, profile & workspace settings), Socket.IO live notifications, Mongoose transaction workflows, CSV templates/seed scripts, automated backend & frontend test suites, and Render/Vercel deployment templates. Production live deployment requires configuring MongoDB Atlas network access and Render environment variables.
