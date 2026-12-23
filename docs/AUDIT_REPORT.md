# MediAssist AI — Comprehensive System Audit & Baseline Report (Phase 0)

**Hospital Organization:** Faiz Memorial Hospital, Islamabad  
**Institution:** Air University Islamabad (Final Year Project)  
**Audit Date:** October 2026  
**Auditor:** Principal Full-Stack Engineer, QA Lead & Product Designer  
**Status:** Audit Complete — Awaiting Approval to Begin Phase 1

---

## 1. Executive Summary

MediAssist AI was audited end-to-end across its full stack (React 19 + TypeScript frontend, FastAPI Python backend, Docker/Makefile orchestration, machine learning models, and clinical safety constraints).

The system currently possesses a high-quality frontend UI scaffold with responsive clinical theme styling (`#0F6E56` forest emerald, dark slate accents) and an operational FastAPI backend service. However, the application currently functions as a **client-side simulation prototype**:
1. **Frontend-Backend Decoupling:** The frontend makes **zero network calls** to the backend. All user records, appointments, and vitals exist only in `localStorage` (`accountStore.ts`) or React component state.
2. **Missing Backend Business Logic:** The FastAPI backend contains only 3 static endpoints (`/`, `/health`, `/ready`). There are no database tables, no Alembic migrations, no authentication routes, no appointment endpoints, and no inference APIs.
3. **Missing Public Hospital Landing Page & Route Hierarchy:** The application lacks a standard router (`react-router-dom` is installed but unconfigured). Anonymous users land directly on an internal portal picker rather than a hospital homepage.
4. **Dead Controls & Incomplete Clinical Workflows:** Several key buttons (such as "Book Appointment" on the home banner, "Reschedule" on appointments, document downloads, lab report viewers) lack handlers.
5. **Mobile Viewport Defect:** On mobile viewports (<768px), the desktop sidebar is hidden (`hidden md:flex`), but no bottom tab bar or hamburger menu exists, leaving mobile users unable to navigate between tabs.

All existing test suites pass (`3/3` backend pytest, `8/8` frontend vitest), linters are clean (`ruff` 0 errors, `oxlint` 4 warnings), and security baselines are intact.

---

## 2. Baseline Test, Lint & Security Metrics

| Layer | Tool | Result | Details |
|---|---|---|---|
| **Backend Tests** | Pytest 9.1.1 | **3 / 3 Passed** | `test_root_endpoint`, `test_health_check`, `test_readiness_check` |
| **Frontend Tests** | Vitest 5.0.4 | **8 / 8 Passed** | Navigation, tab switching, auth validation, account registration |
| **Frontend Type Check** | TypeScript `tsc --noEmit` | **Clean (0 errors)** | Full strict type adherence across all `.tsx` components |
| **Frontend Linter** | Oxlint 1.81.0 | **0 Errors, 4 Warnings** | Warnings in `ChatWidgetDrawer.tsx` (unmemoized handler, unused `err`) |
| **Backend Linter** | Ruff 0.17.0 | **Clean (0 errors)** | PEP 8, formatting, type annotation checks passed |
| **Frontend Dependencies**| `npm audit` | **0 Vulnerabilities** | All 25 production and dev packages clean |
| **Backend Dependencies** | Manual CVE Audit | **Verified Clean** | Pydantic v2, FastAPI, SQLAlchemy 2.0, Passlib, PyJWT up to date |
| **Runtimes** | Node / Python / OS | **Verified** | Node v24.19.0, Python 3.11.9, Windows 11 x64 |

---

## 3. Top 20 Most Severe Issues Identified

The following 20 issues represent the highest-priority architectural, functional, and safety defects identified during Phase 0:

1. **[BLOCKER] Zero API Integration:** The frontend operates completely isolated from the backend. No REST or WebSocket calls are made; all authentication and hospital records live in ephemeral client storage.
2. **[BLOCKER] Empty Backend Data Layer:** FastAPI backend lacks SQLAlchemy ORM models, Alembic migrations, and database engine initialization. Port 5432 PostgreSQL is not utilized; SQLite fallback is unconfigured.
3. **[BLOCKER] Zombie Process Port Conflict:** A rogue background Python process (`ModernEduComplex-SMS-Web`, PID 32856) occupied port 8000, preventing FastAPI from binding on fresh launch.
4. **[BLOCKER] Missing Makefile Target Scripts:** `make seed` and `make train` fail because `scripts/seed_db.py`, `backend/ml/train_noshow.py`, and `train_disease.py` are absent from the filesystem.
5. **[BLOCKER] Lack of URL Routing & Route Guards:** `react-router-dom` is installed but unused. The app switches views via root component state (`<App />`). Typing URLs (e.g. `/doctor/overview`) does not navigate; page refresh resets application state.
6. **[MAJOR] Absence of Public Organization Website:** The root path loads an internal portal switcher. There is no public landing page for Faiz Memorial Hospital featuring services, doctor search, hospital history, emergency numbers, or legal pages.
7. **[MAJOR] Mobile Navigation Blackout (<768px):** On mobile devices (360px–768px), the sidebar collapses to `hidden md:flex` without a bottom navigation bar or mobile drawer, making tab switching impossible.
8. **[MAJOR] Doctor Self-Activation Safety Violation:** Doctors can self-register and immediately log in to the clinical CDSS. Clinical governance requires an application workflow (PMDC verification, credentials check) subject to Admin approval before activation.
9. **[MAJOR] Incomplete Auth & Token Lifecycle:** No JWT access/refresh token rotation, no password reset tokens, no email verification link mechanism, and no account lockout timers.
10. **[MAJOR] Static File 404 on Embed Widget:** `<script src="http://localhost:8000/widget/embed.js">` returns 404 because FastAPI has not mounted the `/widget` directory.
11. **[MAJOR] Patient Home "Book Appointment" Dead CTA:** Clicking the main "Book Appointment" button on the patient home banner triggers no action.
12. **[MAJOR] Appointment Reschedule Dead Button:** Clicking "Reschedule" on any active appointment does nothing (no modal, no slot picker).
13. **[MAJOR] Unhandled Appointment Cancellation:** Clicking "Cancel" immediately sets status to cancelled without confirmation, reason selection, or cancellation policy enforcement.
14. **[MAJOR] Inactive Health Record Downloads & Viewers:** In "My Health Records", clicking "Export PDF" or clicking "View" on diagnostic lab reports triggers no event.
15. **[MAJOR] Fragmented Doctor Consultation Workflow:** Doctor portal lacks a unified Consultation Workspace where patient history, CDSS recommendations, live drug interaction checks, notes, and prescriptions are combined into a single visit lifecycle.
16. **[MAJOR] Hardcoded Admin Analytics:** Admin analytics charts (appointment throughput, chatbot queries, specialty share) render static JavaScript arrays rather than live aggregated database queries.
17. **[MAJOR] Missing Real-Time Drug Interaction Checking:** Doctor prescription builder lacks an automated pre-save OpenFDA rule check against the patient's existing active medications.
18. **[MINOR] Absence of Dev Mailbox Sink:** No `/dev/mailbox` page or console sink exists to inspect verification emails, password reset tokens, or appointment confirmation notifications.
19. **[MINOR] Missing Patient Onboarding Wizard:** First-time patient login lacks a 3-step onboarding flow to capture baseline medical data (blood group, allergies, chronic conditions, emergency contact).
20. **[MINOR] Oxlint Compiler Warnings:** Four warnings in `ChatWidgetDrawer.tsx` regarding unmemoized handlers in `useEffect` and an unused error parameter.

---

## 4. Detailed Audit Findings by Area

### A. Environment, Orchestration & Boot
- **Host Docker Availability:** Docker CLI is not installed on the Windows host. Local execution relies on `python -m scripts.run_dev` or `make dev`.
- **Port Conflict Resolution:** `scripts/run_dev.py` was executed after terminating rogue process 32856. A persistent pre-flight port check must be built into `run_dev.py` to automatically detect and notify developers of port collisions.
- **Unified Launch:** When run via `python -m scripts.run_dev`, both FastAPI (8000) and Vite (5173) boot within 1.5s with zero compilation errors.

### B. Architecture & Data Flow
- **Client Storage Bottleneck:** The application currently relies on `localStorage` for user registry (`mediassist_registered_accounts_v1`). If a user clears their cache or opens an incognito window, registrations are reset to default demo accounts.
- **Backend Service Vacuum:** Although FastAPI is configured with CORS and logging, the router contains zero endpoints under `/api/v1`.
- **Database Fallback:** The settings specify `SQLITE_FALLBACK_URL="sqlite+aiosqlite:///./mediassist_dev.db"`, but no engine or session maker is wired in `app/core/`.

### C. Public Website & Front Door
- **Current State:** Direct render of `AuthScreen.tsx` with 3 role cards.
- **Required Healthcare Architecture:**
  - Public Hospital Landing Page for Faiz Memorial Hospital (`/`).
  - Hero with branding and emergency helpline (`1122`).
  - Dynamic departments/services grid populated from database.
  - Public "Find a Doctor" search directory with specialty filters.
  - Anonymous "Ask MediAssist" floating widget operating in restricted, no-PHI mode.
  - Dedicated pages for Privacy Policy (`/privacy`), Terms of Service (`/terms`), Medical Disclaimer (`/disclaimer`), and Cookie notice (`/cookies`).

### D. Authentication, Authorization & Security
- **Registration Validation:**
  - Client validates required non-empty fields, but lacks Pakistani phone regex (`^(\+92|0)3\d{9}$`).
  - Missing Date of Birth, Gender, Confirm Password, and Terms acceptance.
- **Doctor Credentialing:**
  - Doctor registration immediately provisions an active account. A legitimate hospital portal requires an onboarding application (`status='pending'`) requiring PMDC license document upload and admin approval.
- **Session Management:**
  - Missing JWT access + refresh token rotation, silent token refresh, auto-logout on expiration with redirect to return URL, and active sessions list.
- **Route Guards:**
  - Role protection is currently managed in component state. Direct URL typing or role escalation is not protected at the network layer.

### E. Patient Portal Tabs
- **Home Tab:** AI Health Score is static (87/100) with hardcoded metrics. "Book Appointment" CTA is non-functional.
- **My Appointments:** Filter buttons work, but "Reschedule" is a dead button. Cancellation has no prompt. Double-booking prevention and .ics export are missing.
- **Doctors Directory:** Filtering works in memory, but booking does not check real schedule slot availability.
- **My Health Records:** Vitals are static. No form exists for patients to log new BP or glucose readings. Export PDF and lab report previews are inactive.
- **Messages:** Sent messages are appended to local state and reset upon tab switch. No WebSocket or SSE connection.
- **Billing-lite:** Completely absent.

### F. Doctor Portal & CDSS Workspace
- **Overview:** Displays patient switchers, but clinical notes are not persisted to a database.
- **CDSS & Prescriptions:** Lacks inline interaction warnings against patient medication history before saving prescriptions.
- **Schedule Management:** Doctor availability is hardcoded; working hours and leave calendar cannot be edited.
- **Printable Prescriptions:** No formatted letterhead PDF export exists for prescriptions.

### G. Admin Portal & Clinical Triage
- **Overview:** All charts render hardcoded mock data.
- **User Management:** No user list or activation/suspension toggles exist.
- **Doctor Applications Queue:** Completely absent.
- **Knowledge Base:** Stepper UI exists, but no real FAISS chunking or PDF ingestion occurs.
- **Audit Logs:** No immutable audit log viewer exists.

### H. Responsive & Viewport Analysis
- **1440px (Desktop):** Pristine layout, elegant typography, proper spacing.
- **768px (Tablet):** Desktop sidebar consumes 224px, cramping clinical tables.
- **360px (Mobile):** Desktop sidebar is hidden (`hidden md:flex`), leaving the user with **no navigation bar**. Mobile users cannot switch between tabs.

---

## 5. Phase-by-Phase Remediation Roadmap

```mermaid
graph TD
    P0[Phase 0: Audit & Baseline Complete] --> P1[Phase 1: Public Website & Auth Lifecycle]
    P1 --> P2[Phase 2: Patient Portal Complete]
    P2 --> P3[Phase 3: Doctor Portal & CDSS Workspace]
    P3 --> P4[Phase 4: Admin Portal & Governance]
    P4 --> P5[Phase 5: Realism, Pakistani Data & Polish]
    P5 --> P6[Phase 6: Hardening, Security & E2E]
    P6 --> P7[Phase 7: Docs, OpenAPI & Handover]
```

### Phase 1: Public Website & Authentication (The Front Door)
1. Set up React Router v7 with browser history and route guards (`/`, `/doctors`, `/departments`, `/login`, `/register`, `/dev/mailbox`, `/app/*`, `/doctor/*`, `/admin/*`).
2. Build Faiz Memorial Hospital public landing page: Hero, services grid, "Find a Doctor", trust & privacy, FAQs, emergency 1122 strip, legal routes.
3. Build complete authentication engine:
   - Backend JWT access + refresh token rotation with SQLite/Postgres persistence.
   - Patient self-registration with Pakistani phone validation and password strength meter.
   - Dev Mailbox (`/dev/mailbox`) to view verification and password reset emails.
   - Doctor application workflow with PMDC license upload (`status='pending'`).
   - First-login patient onboarding wizard (3 steps).
   - Global Error Boundary, 404, 403, and 500 pages.

### Phase 2: Patient Portal: Every Tab Complete
1. Build responsive mobile bottom navigation bar and desktop sidebar.
2. Wire all 8 tabs to real backend APIs: Home, My Appointments, Doctors, AI Assistant, Health Records, Messages, Notifications, Settings.
3. Implement interactive appointment booking wizard with slot availability, conflict safety, reschedule drawer, cancellation policy modal, and .ics export.
4. Implement Health Records vitals logger (BP, glucose, weight) with historical charts, lab document uploader, and downloadable EHR PDF.
5. Add Billing-lite tab with consultation invoices and downloadable PDF receipts.

### Phase 3: Doctor Portal: CDSS & Consultation Workspace
1. Build unified Consultation Workspace integrating patient context, live CDSS, disease predictor, OpenFDA drug interaction checker, notes, and prescription builder.
2. Implement doctor availability management (working hours, slots, time-off).
3. Generate printable prescriptions and visit summaries with official hospital letterhead.
4. Wire XAI Center (SHAP waterfall charts, DiCE counterfactual sliders) to backend explanation endpoints.

### Phase 4: Admin Portal: Every Tab Complete
1. Implement real user management (search, filter, activate/suspend, reset password).
2. Implement Doctor Applications review queue with Approve/Reject actions and email notifications.
3. Implement Departments & Services CRUD updating public site and RAG knowledge base.
4. Implement Emergency Triage Queue with SLA countdown timers and resolution logging.
5. Implement Knowledge Base document chunking, upload, and FAISS re-indexing with real progress.
6. Implement System Settings and immutable Audit Trail viewer.

### Phase 5: Realism, Pakistani Data & Polish
1. Deterministic database generator seeding 60 PMDC consultants, 1,000 Pakistani patients, and 15,000 historical appointments.
2. Complete accessibility pass (WCAG 2.1 AA) and dark mode verification.
3. TanStack Query caching and optimistic mutation updates.

### Phase 6: Bug Hunt, Security & Performance
1. Comprehensive Playwright E2E suites covering patient booking, doctor consultation, and admin triage.
2. Security review: IDOR tests, rate-limiting, CSRF protection, input sanitization.
3. Performance tuning: API p95 < 300ms, bundle optimization.

### Phase 7: Documentation & Handover
1. Finalize README with one-command run, User Guides, Admin Guide, and 7-minute demonstration script.
