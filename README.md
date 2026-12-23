# MediAssist AI — Two-Panel Agentic Hospital Intelligence Platform

[![CI Pipeline](https://github.com/air-university/mediassist-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/air-university/mediassist-ai/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python: 3.11+](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://www.python.org/)
[![React: 19](https://img.shields.io/badge/React-19-cyan.svg)](https://react.dev/)

> **Final Year Project (BS Artificial Intelligence) — Air University Islamabad**  
> **Target Deployment:** Faiz Memorial Hospital, Islamabad  
> **Key Standard:** Production-grade, auditable, and defensible clinical AI platform.

---

## ⚠️ Mandatory Medical Disclaimer
> **AI-generated recommendations must be verified by a licensed medical professional.**  
> MediAssist AI augments clinical practitioners and guides patient navigation; it **never replaces** licensed medical judgment. The patient chatbot strictly avoids giving definitive diagnoses or prescriptions.

---

## 1. System Architecture

```mermaid
graph TB
    subgraph "Clients & Presentation Layer"
        P_UI["Patient Portal<br/>(React 19 + Tailwind)"]
        D_UI["Doctor CDSS<br/>(React 19 + Shadcn/UI)"]
        A_UI["Admin Analytics Hub<br/>(Onboarding Wizard)"]
        WIDGET["Embeddable Widget<br/>(Shadow DOM)"]
    end

    subgraph "API Gateway (FastAPI 0.110+)"
        GW["FastAPI Core"]
        AUTH["JWT + RBAC Middleware<br/>(Patient / Doctor / Admin)"]
        AUDIT["AI Audit Interceptor"]
    end

    subgraph "AI & ML Intelligence Services"
        RAG["FAISS Vector Store<br/>+ MiniLM-L6-v2 Embeddings"]
        INTENT["Intent & Sentiment Guardrail<br/>(Emergency Auto-Flagging)"]
        LLM["Provider-Agnostic LLM Adapter<br/>(Gemini / OpenAI / Ollama / Mock)"]
        ML_DISEASE["XGBoost Disease Risk<br/>+ SHAP & DiCE Counterfactuals"]
        ML_NOSHOW["Calibrated XGBoost No-Show<br/>+ Reminder Scheduler"]
        DRUG["OpenFDA & Rule Matrix<br/>+ Pakistani Brand Mapper"]
    end

    subgraph "Persistence Layer"
        PG[(PostgreSQL 16+<br/>Multi-Tenant DB)]
        FAISS_BIN[("FAISS Index Binaries<br/>data/indices/{tenant}.index")]
        MODELS[("Serialized Weights (.joblib)<br/>backend/ml/saved_models/")]
    end

    P_UI --> GW
    D_UI --> GW
    A_UI --> GW
    WIDGET --> GW

    GW --> AUTH
    AUTH --> AUDIT

    AUDIT --> RAG
    AUDIT --> INTENT
    AUDIT --> LLM
    AUDIT --> ML_DISEASE
    AUDIT --> ML_NOSHOW
    AUDIT --> DRUG

    RAG --> FAISS_BIN
    ML_DISEASE --> MODELS
    ML_NOSHOW --> MODELS
    AUDIT --> PG
```

---

## 2. Six AI Techniques Implemented
1. **Hospital Grounded RAG:** FAISS vector store with local `sentence-transformers/all-MiniLM-L6-v2` embeddings; queries Faiz Memorial Hospital knowledge base with strict confidence score gates (< 0.65 triggers refusal & human handoff).
2. **Clinical Intent Classification:** Categorizes queries into `symptom`, `booking`, `faq`, `emergency`, and `smalltalk`.
3. **Real-time Distress & Sentiment Detection:** Evaluates patient distress continuous scoring (0.0 to 1.0) and emergency regex safety nets to immediately surface emergency services (1122) and auto-flag cases to hospital admin.
4. **Supervised ML Clinical Risk & Operations:**
   - **XGBoost Disease Risk Predictor:** Top-3 diagnosis probabilities with bootstrap confidence intervals.
   - **XGBoost No-Show Predictor:** Calibrated probability model categorizing booking risks (`LOW`, `MEDIUM`, `HIGH`) and driving automated reminders.
5. **Pharmacological Intelligence:** OpenFDA drug label integration + curated clinical rule matrix + Pakistani brand-to-generic mapper (e.g., Risek -> Omeprazole, Panadol -> Paracetamol).
6. **Explainable AI (XAI) & Audit Center:** Native TreeSHAP waterfall values, DiCE actionable counterfactual recourse, RAG passage attribution, and an immutable audit trail (`ai_audit_logs`).

---

## 3. Quickstart Guide

### Option A: Local Development
```bash
# 1. Clone repository
git clone https://github.com/air-university/mediassist-ai.git
cd "MediAssist AI"

# 2. Configure environment variables
cp .env.example .env

# 3. Start development servers concurrently
python -m scripts.run_dev
# Backend: http://localhost:8000/docs
# Frontend: http://localhost:5173
```

### Option B: Docker Compose
```bash
docker compose up --build
```

---

## 4. Default Seed Demo Credentials
| Role | Email | Password | Access Capabilities |
|---|---|---|---|
| **Patient** | `ahmed@mediassist.pk` | `Patient@123` | Health records, AI health score, doctors directory, private appointment booking |
| **Doctor** | `dr.ali@mediassist.pk` | `Doctor@123` | CDSS assessment, affiliated hospital display, assigned patient queue, XAI |

---

## 5. Automated Verification & Testing
```bash
# Run backend pytest suite
make test-backend

# Run frontend vitest suite
make test-frontend

# Run linter
make lint
```
