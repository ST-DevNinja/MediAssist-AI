# MediAssist AI — System Architecture Specification

## 1. System Context & Overview
MediAssist AI is a multi-tier clinical intelligence and patient navigation system designed for deployment at **Faiz Memorial Hospital, Islamabad**.

The system provides three primary interaction channels:
1. **Patient Web Experience:** Multi-turn conversational triage, symptom-to-specialist mapping, instant slot booking, and personalized AI Health Dashboard.
2. **Doctor Clinical Decision Support System (CDSS):** Real-time patient assessment, XGBoost disease probability estimation with SHAP attributions, recommended diagnostic tests, editable treatment plans, and daily queue with no-show risk indicators.
3. **Hospital Administration & Onboarding Hub:** Dynamic knowledge base document ingestion, training status monitoring, operational analytics (specialties, appointments, chatbot trends), and emergency flagged conversation resolution.
4. **Embeddable Hospital Widget:** Lightweight Shadow DOM / JavaScript launcher (`widget/embed.js`) embeddable into any healthcare institution website.

---

## 2. Security Boundaries & Multi-Tenancy

```
+----------------------------------------------------------------------------------+
|                            Client Boundary (Web / Widget)                        |
|   - HTTPS Only                                                                   |
|   - JWT in Authorization Header (Bearer <token>)                                 |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
|                            API Gateway (FastAPI)                                 |
|   - CORS Whitelist                                                               |
|   - Rate Limiting                                                                |
|   - Pydantic v2 Schema Validation                                                |
|   - JWT Decode & RBAC Validation (Patient, Doctor, Admin)                        |
+----------------------------------------------------------------------------------+
                                        |
                                        v
+----------------------------------------------------------------------------------+
|                       Service & Domain Logic Boundary                            |
|   - Automatic Tenant Scope Filter: WHERE hospital_id = current_user.hospital_id  |
|   - PII Sanitization before LLM context generation                               |
|   - Real-time Audit Interceptor (AI Audit Trail in ai_audit_logs table)          |
+----------------------------------------------------------------------------------+
                     |                                       |
                     v                                       v
+-----------------------------------+   +------------------------------------------+
|       PostgreSQL Multi-Tenant     |   |         Physical Storage Isolation       |
|   - Relational Tables             |   |   - FAISS: data/indices/{hospital_id}.idx|
|   - JSONB Feature Storage         |   |   - Joblib ML weights (version-tracked)  |
+-----------------------------------+   +------------------------------------------+
```

---

## 3. Technology Stack Justification
- **FastAPI (Python 3.11+):** Asynchronous high-performance web framework with native OpenAPI schema generation and tight integration with Python ML libraries (XGBoost, SHAP, FAISS).
- **SQLAlchemy 2.0 (Async):** Type-safe ORM supporting both PostgreSQL in production and SQLite in memory for ultra-fast local testing.
- **FAISS & SentenceTransformers:** Runs 100% locally with zero embedding API cost or latency, ensuring clinical patient queries never leave the on-premise infrastructure for embedding calculation.
- **XGBoost & SHAP:** Industry standard for tabular clinical risk prediction, offering superior calibration, resistance to overfitting on clinical metrics, and exact local feature attributions via TreeSHAP.
- **React 19 + TypeScript + Vite + Tailwind:** Modern reactive frontend matching the provided high-fidelity clinical mockups.
