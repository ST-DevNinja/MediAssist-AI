# MediAssist AI — Architectural Decision Records (ADRs)

This document tracks fundamental architectural, machine learning, and technological decisions made during the design and development of MediAssist AI.

---

### ADR-001: Hybrid Database Architecture (PostgreSQL Primary + SQLite Async Local Dev Fallback)
- **Status:** Accepted
- **Context:** While production and CI environments run PostgreSQL 16+ via Docker, local development and lightweight headless test suites require instantaneous spin-up without requiring an active PostgreSQL daemon running on local ports.
- **Decision:** Implement SQLAlchemy 2.0 with conditional driver resolution:
  - If `DATABASE_URL` is PostgreSQL, use `asyncpg`.
  - If running in local lightweight test mode or SQLite fallback is chosen, use `aiosqlite`.
  - Ensure all JSON/JSONB queries utilize SQLAlchemy standard JSON types that transparently serialize across both engines.
- **Consequences:** Tests run in < 2 seconds in-memory while production preserves PostgreSQL JSONB indexing and concurrency.

---

### ADR-002: Deterministic Provider-Agnostic LLM Client Abstraction
- **Status:** Accepted
- **Context:** The system must run during university defenses and evaluations where external internet access might be unstable, API keys could expire, or rate limits could be hit.
- **Decision:** Build an abstract `LLMClient` class with four adapters:
  1. `GeminiAdapter`: Production default via `google-generativeai`.
  2. `OpenAIAdapter`: OpenAI / Groq compatible API.
  3. `OllamaAdapter`: Local self-hosted LLM runtime.
  4. `MockLLMAdapter`: Deterministic offline retrieval synthesizer for test suites and offline presentation demos.
- **Consequences:** 100% demo defensibility with zero reliance on external network connectivity.

---

### ADR-003: Physical Vector Partitioning for Multi-Tenancy
- **Status:** Accepted
- **Context:** Hospitals must have strict data isolation. Shared vector spaces with logical filtering run the risk of vector leakage or complex query overhead in FAISS.
- **Decision:** Store FAISS index binaries per tenant: `data/indices/{hospital_id}.index`. The RAG service binds to the active tenant's index binary exclusively.
- **Consequences:** Zero probability of cross-tenant clinical document leakage.

---

### ADR-004: Emergency Safety Net Before LLM Processing
- **Status:** Accepted
- **Context:** Medical chatbots must prioritize patient safety. LLM generation can hallucinate or introduce latency during acute emergencies (e.g., myocardial infarction cues).
- **Decision:** Patient chat messages are scanned first by a deterministic regex + sentiment emergency evaluator. If distress or acute emergency cues are triggered:
  - LLM invocation is skipped.
  - A deterministic safety message directing to local emergency rescue (1122 / Hospital ER) is immediately returned.
  - An entry is inserted into `flagged_conversations` with `CRITICAL` severity for administrative review.
- **Consequences:** Absolute safety compliance and adherence to clinical ethics guidelines.

---

### ADR-005: OpenFDA Resilience & Local Clinical Rule Fallback
- **Status:** Accepted
- **Context:** OpenFDA does not have a dedicated pairwise drug interaction API and is susceptible to external downtime. Furthermore, many Pakistani medications are prescribed by domestic brand names (e.g., Risek, Panadol, Lipiget).
- **Decision:** Combine OpenFDA drug label parsing with:
  1. A curated, rule-based clinical interaction matrix covering high-risk pharmaceutical pairs.
  2. A local Pakistani brand-to-generic dictionary.
  3. In-memory LRU caching (24h TTL) with automatic fallback to offline rules.
- **Consequences:** High availability and localization for Pakistani clinical environments.
