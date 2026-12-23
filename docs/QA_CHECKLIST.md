# MediAssist AI — Living QA Checklist

This checklist defines the complete acceptance criteria for every phase of MediAssist AI (Faiz Memorial Hospital, Islamabad).

---

## 1. System Boot & Infrastructure (Phase 0)
- [x] Backend starts with one command (`python -m scripts.run_dev` or `make dev`).
- [x] Frontend Vite starts without bundling or syntax errors on port 5173.
- [x] Port conflicts are detected and resolved automatically without manual process hunting.
- [x] Liveness probe (`GET /health`) returns 200 OK.
- [x] Readiness probe (`GET /ready`) returns 200 OK.
- [x] Static files for standalone widget (`/widget/embed.js`, `/widget/demo.html`) resolve with 200 OK.
- [ ] Database migrations execute cleanly on PostgreSQL 16 and SQLite fallback.
- [ ] Database seeder populates realistic Pakistani hospital dataset without foreign-key violations.
- [ ] ML models load correctly (No-show XGBoost, Disease risk XGBoost, Intent classifier).

---

## 2. Public Website & Front Door (Phase 1)
- [ ] Root route (`/`) renders Faiz Memorial Hospital landing page.
- [ ] Hero section introduces MediAssist AI with clear hospital branding.
- [ ] Departments / Services grid populated dynamically from DB with specialty descriptions.
- [ ] "Find a Doctor" search bar filters consultants by name and specialty in real-time.
- [ ] Doctor public profile pages display qualifications, PMDC registration, and fees.
- [ ] Anonymous floating "Ask MediAssist" widget operates in no-PHI mode.
- [ ] Legal routes render completely: Privacy Policy (`/privacy`), Terms of Service (`/terms`), Medical Disclaimer (`/disclaimer`), Cookie notice.
- [ ] Mandatory Medical Disclaimer visible across all public pages.

---

## 3. Authentication & Account Lifecycle (Phase 1)
- [ ] Patient registration with full Pakistani phone validation (`+92` / `03xx`) and password strength meter.
- [ ] Email verification flow with expiring tokens visible in Dev Mailbox (`/dev/mailbox`).
- [ ] Sign in with email OR phone number + password; rate-limiting and account lockout protection.
- [ ] Password reset flow via one-time expiring reset token.
- [ ] Doctor onboarding workflow: doctors apply with PMDC license; status set to `Pending`; admin review required.
- [ ] Admin account creation restricted to seeding and invite links (no public registration).
- [ ] First-login patient onboarding wizard (medical basics, allergies, emergency contacts).
- [ ] Role-based route guards: unauthorized route visits display dedicated 403 Forbidden page.
- [ ] Session expiry triggers modal prompt to re-authenticate with return-to-route behavior.
- [ ] Global error boundary catches unexpected runtime crashes with "Report Problem" action.

---

## 4. Patient Portal Tabs (Phase 2)
- [ ] **Home**: Real stats from DB, dynamic AI health score calculation popover, active prescriptions, upcoming appointments.
- [ ] **My Appointments**: Status tabs (Upcoming, Past, Cancelled), conflict-safe slot booking, cancel with reason, reschedule dialog, .ics export, PDF confirmation download.
- [ ] **Doctors Directory**: Real-time filters (specialty, availability, fees), doctor profile drawer, direct booking CTA.
- [ ] **AI Assistant**: Full-page chat with conversational history, source chips, quick suggestions, emergency distress banner.
- [ ] **My Health Records**: Vitals logging form (BP, glucose, weight) with chart visualization, lab document upload with file validation, PDF EHR export.
- [ ] **Messages**: Doctor-patient asynchronous messaging thread with attachments and unread indicators.
- [ ] **Notifications**: Center with read/unread status, notification preferences per channel (in-app, email, SMS).
- [ ] **Settings / Profile**: Profile info edit, photo upload, password change, active sessions list, data export request, account deletion request.
- [ ] **Billing-lite**: Consultation invoice list, payment status, downloadable receipt PDF.

---

## 5. Doctor Portal & CDSS Workspace (Phase 3)
- [ ] **Overview**: Today's appointment queue with XGBoost no-show risk badges, next patient card, quick action drawer.
- [ ] **My Patients**: Searchable directory, detailed patient dossier (vitals history, past visits, active prescriptions).
- [ ] **Consultation Workspace**: Unified workflow integrating chief complaint, live CDSS recommendations, drug interaction checks, clinical notes, and prescription builder.
- [ ] **Drug Intelligence**: Real-time OpenFDA interaction checking against patient active medications; severe warnings enforce audited doctor override reason.
- [ ] **Disease Risk Predictor**: Form with lab values computing multi-disease probabilities with confidence intervals.
- [ ] **XAI Center**: SHAP waterfall explanations and DiCE counterfactual sliders for patient risk factors.
- [ ] **Appointments & Availability**: Clinic hours configuration, leave management, walk-in registration.
- [ ] **Printable Outputs**: Prescriptions and visit summaries generate formatted PDFs with official hospital letterhead.

---

## 6. Admin Portal (Phase 4)
- [ ] **Overview**: Organization-wide metrics (patient count, appointment throughput, no-show rate, chatbot queries).
- [ ] **User Management**: Patient and staff table with search, role filters, activation/suspension toggles.
- [ ] **Doctor Applications**: PMDC credential review queue with Approve and Reject actions triggering notification emails.
- [ ] **Departments & Services**: CRUD interface updating public directory and RAG knowledge base.
- [ ] **Knowledge Base Management**: Document chunk preview, upload PDF/CSV, FAISS re-indexing with progress bar.
- [ ] **Emergency Triage Queue**: Flagged conversation severity sorting, SLA countdown timer, note logging, resolution state machine.
- [ ] **AI Insights & Reports**: Aggregate satisfaction, common symptoms, model drift monitoring.
- [ ] **Audit Trail**: Immutable system action log with search, role filters, and CSV export.
- [ ] **Hospital Settings**: Branding, working hours, LLM provider selector, local vs external LLM toggle.

---

## 7. Realism, Data & Responsiveness (Phase 5)
- [ ] Database seeded with 60 doctors, 1,000 patients, and 15,000 historical appointments.
- [ ] Consistent clinical design system tokens applied across all views.
- [ ] Mobile navigation (bottom tab bar / drawer) verified functional at 360px viewport width.
- [ ] Tablet layout verified functional at 768px viewport width.
- [ ] Desktop layout verified functional at 1440px viewport width.
- [ ] Keyboard navigation and accessibility (WCAG 2.1 AA) pass.

---

## 8. Security & Edge Case Hardening (Phase 6)
- [ ] OWASP Top 10 compliance: IDOR tests confirm patients cannot read other patients' records.
- [ ] Rate limiting on authentication and AI endpoints.
- [ ] Input sanitization against XSS and SQL injection.
- [ ] Concurrent slot booking race condition prevention.
- [ ] Double-submit prevention on all forms.
- [ ] Playwright E2E suites passing 3 consecutive runs across all primary workflows.
