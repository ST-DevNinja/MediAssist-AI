# MediAssist AI — Engineering Progress Tracker

**Repository:** `MediAssist AI`  
**Target:** Faiz Memorial Hospital, Islamabad  
**Institution:** Air University Islamabad (Final Year Project)  
**Standard:** Zero TODOs, typed modules, automated test passes after each phase.

---

## Phase Status Summary

| Phase | Description | Status | Verification & Test Coverage | Mocks / Fallbacks |
|---|---|---|---|---|
| **Phase 0** | Scaffolding, Infrastructure, Docker, CI/CD | ✅ Completed | Smoke tests passed (3/3 backend, 3/3 frontend), build clean | Offline Mock LLM, SQLite dev fallback |
| **Phase 1** | Multi-Tenant DB, RBAC, Auth, Synthetic Data | 🔄 In Progress | Models, migrations, JWT tests, tenant isolation | Synthetic Pakistani hospital generator |
| **Phase 2** | RAG, Vector Search, Provider-Agnostic LLM | ⏳ Pending | Embedding speed, grounded retrieval tests | Deterministic Mock LLM adapter |
| **Phase 3** | Patient Chatbot, Intent, Distress Safety Net | ⏳ Pending | Intent F1, emergency safety tripwire, booking | Simulated SMS/Email provider stubs |
| **Phase 4** | Appointments & XGBoost No-Show ML | ⏳ Pending | Model ROC-AUC/Brier, reminder job idempotency | Calibrated synthetic Kaggle surrogate |
| **Phase 5** | Disease Risk Predictor & SHAP Explainability| ⏳ Pending | Stratified CV, SHAP additivity, CI intervals | Synthetic clinical validation corpus |
| **Phase 6** | Pharmacological Intel & OpenFDA Rule Matrix | ⏳ Pending | Fixture tests, rule matrix interaction pairs | Recorded OpenFDA fixtures & offline badge |
| **Phase 7** | XAI Center, DiCE Counterfactuals, Audit Trail| ⏳ Pending | Mutable feature constraints, audit middleware | Synthetic feature baselines |
| **Phase 8** | Doctor CDSS, Patient Records, Dashboards | ⏳ Pending | Vitest UI, responsive mobile/desktop | In-memory session store |
| **Phase 9** | Admin Hub, Hospital Onboarding, Web Widget | ⏳ Pending | Stepper flow, Recharts analytics, embed.js | Synthetic background indexing progress |
| **Phase 10**| Hardening, CI/CD, E2E Tests, Defense Package | ⏳ Pending | Pytest >=80%, Playwright E2E, Defense Script | N/A |

---

## Detailed Phase Execution Log

### Phase 0: Scaffolding, Development Environment & CI/CD
- **Date:** October 2026
- **Status:** ✅ Completed & Verified
- **What Was Built:**
  - Standardized repository structure matching specification exactly (`backend/`, `frontend/`, `widget/`, `data/`, `scripts/`, `docs/`).
  - Root orchestration files: `Makefile`, `docker-compose.yml`, `.env.example`, `.env`, `.gitignore`, `.github/workflows/ci.yml`.
  - Backend project foundation: `backend/requirements.txt`, `backend/pyproject.toml`, `backend/Dockerfile`, `backend/app/main.py` with `/health`, `/ready`, and medical disclaimer header.
  - Frontend foundation: React 19 + TypeScript + Vite + Tailwind CSS design system tokens matching clinical mockup color scheme (`#0F6E56`, slate darks `#182330`).
  - Authentication & Role Selection Gateway: Created `AuthScreen.tsx` displaying initial role selection between Patient Portal, Doctor CDSS Portal, and a discrete side option for Hospital Administration & IT Staff. Supports Sign In, Registration, and 1-Click Instant Demo Login for evaluators.
  - Complete Left-Panel Tab Routing:
    - Patient Portal: Added full dedicated views for `Home`, `My Appointments` (status filters, No-Show risk pills, reschedule/cancel), `My Health Records` (vitals timeline, active prescriptions, lab reports), `AI Recommendations` (grounded RAG protocols), `Doctors` (directory of 40 Pakistani consultants with fees and booking), `Messages`, and `Settings`.
    - Doctor CDSS Portal: Added full dedicated views for `Overview` (active consult), `My Patients` (assigned directory with active patient switcher), `AI Assistant` (clinical reasoning chat), `Appointments` (weekly queue with slot controls), `Analytics & XAI`, and `Settings`.
  - Sign Out / Switch Account: Added logout control to top `HeaderBar` that returns cleanly to the initial authentication portal.
  - Windows terminal unicode fix: Configured safe stdout UTF-8 encoding in `scripts/run_dev.py` preventing cp1252 charmap crashes.
  - Standalone embeddable widget launcher: `widget/embed.js` (Shadow DOM isolation) and `widget/demo.html`.
  - Initial living docs: `docs/PROGRESS.md`, `docs/DECISIONS.md` (ADR-001 through ADR-005), `docs/ARCHITECTURE.md`, root `README.md`.
- **How to Run:**
  - Local Dev Concurrent: `python -m scripts.run_dev`
  - Backend Only: `cd backend && uvicorn app.main:app --reload`
  - Frontend Only: `cd frontend && npm run dev`
  - Docker Compose: `docker compose up --build`
  - Backend Tests: `python -m pytest backend/tests -v`
  - Frontend Tests: `cd frontend && npm test`
  - Frontend Build: `cd frontend && npm run build`
  - Linter: `ruff check backend/`
- **What is Verified:**
  - Python 3.11.9, Node v24.19.0, npm 11.17.0 runtime environments confirmed.
  - Backend tests: 3/3 passed (`test_smoke.py`: root metadata + disclaimer, liveness `/health`, readiness `/ready`).
  - Frontend tests: 5/5 passed (`App.test.tsx` verifying role selection, patient tab switching, doctor tab switching, and logout flow).
  - Production build: `tsc -b && vite build` bundled cleanly with 0 errors.
  - Live Browser Subagent verification: Loaded `http://localhost:5173`, verified initial role selection gateway, tested all 7 patient left-panel tabs, tested logout, tested all 6 doctor left-panel tabs, and verified all views render completely.
  - Linter: `ruff check backend/` passed cleanly with 0 errors.
- **What is Mocked / Fallback:**
  - `LLM_PROVIDER="mock"` configured by default for deterministic zero-key execution.
  - SQLite dev database fallback configured in config settings if local PostgreSQL is inactive.

