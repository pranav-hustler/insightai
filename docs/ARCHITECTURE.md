# InsightAI – Technical Architecture & API Reference

## 1. System Architecture

```mermaid
flowchart TB
    UI["React + TypeScript + Vite + Tailwind + Recharts"]
    NGINX["Nginx SPA + /api Reverse Proxy"]
    API["FastAPI REST API (JWT Auth + Rate Limiter)"]
    PDF["PyMuPDF Ingestion & Scanned-PDF Detector"]
    CHUNK["Recursive Text Splitter (Page-Preserving)"]
    EMB["SentenceTransformers (384-dim) / Hash Fallback"]
    SEARCH["Hybrid Retrieval Engine (pgvector Cosine + Keyword)"]
    RAG["Grounded RAG Engine + Citation Validator + Injection Defense"]
    GRAPH["LangGraph 5-Node Research Workflow"]
    EVAL["Evaluation Runner (P@K, R@K, MRR, Faithfulness, Latency)"]
    DB[("PostgreSQL 16 + pgvector")]

    UI --> NGINX --> API
    API --> PDF --> CHUNK --> EMB --> DB
    API --> SEARCH --> DB
    API --> RAG --> SEARCH
    API --> GRAPH --> SEARCH
    API --> EVAL --> DB
```

## 2. Database Schema (Normalized PostgreSQL + pgvector)

1. **`users`** — `id` (UUID PK), `email` (unique, indexed), `full_name`, `hashed_password` (bcrypt), `is_active`, `created_at`, `updated_at`
2. **`revoked_tokens`** — `id` (UUID PK), `jti` (unique, indexed), `revoked_at` (explicit JWT logout revocation)
3. **`documents`** — `id` (UUID PK), `user_id` (FK -> `users.id` CASCADE), `filename`, `file_hash` (SHA-256 indexed per user for duplicate detection), `file_size_bytes`, `page_count`, `status` (`pending` | `processing` | `processed` | `ocr_required` | `failed`), `error_message`, `metadata_json`, `created_at`, `updated_at`
4. **`document_chunks`** — `id` (UUID PK), `document_id` (FK -> `documents.id` CASCADE), `user_id` (FK -> `users.id` CASCADE), `content`, `page_number`, `chunk_index`, `token_count`, `embedding` (`VECTOR(384)` on PostgreSQL, `JSON` fallback on SQLite), `created_at`
5. **`conversations`** — `id` (UUID PK), `user_id` (FK -> `users.id` CASCADE), `title`, `created_at`, `updated_at`
6. **`messages`** — `id` (UUID PK), `conversation_id` (FK -> `conversations.id` CASCADE), `role`, `content`, `citations_json`, `retrieved_chunk_ids`, `latency_ms`, `created_at`
7. **`evaluation_datasets`** — `id` (UUID PK), `user_id` (FK -> `users.id` CASCADE), `name`, `description`, `items_json`, `created_at`
8. **`evaluation_results`** — `id` (UUID PK), `dataset_id` (FK -> `evaluation_datasets.id` CASCADE), `user_id` (FK -> `users.id` CASCADE), `config_json`, `precision_at_k`, `recall_at_k`, `mrr`, `faithfulness_score`, `citation_accuracy`, `avg_latency_ms`, `details_json`, `created_at`

## 3. REST API Endpoints

| Group | Method & Path | Purpose |
| :--- | :--- | :--- |
| **System** | `GET /api/health` | API, database dialect, pgvector, and LLM config status |
| **Auth** | `POST /api/auth/register` | Create user with bcrypt hash and issue JWT |
| **Auth** | `POST /api/auth/login` | Authenticate user and issue JWT |
| **Auth** | `POST /api/auth/logout` | Revoke active JWT `jti` |
| **Auth** | `GET /api/auth/me` / `PATCH /api/auth/me` | Read or update authenticated user profile |
| **Documents** | `POST /api/documents/upload` | Multi-PDF upload, validation, PyMuPDF extraction, chunking, embedding |
| **Documents** | `GET /api/documents` | List user-owned documents with search, status, and date filters |
| **Documents** | `GET /api/documents/{id}` | Inspect document metadata and chunks |
| **Documents** | `GET /api/documents/{id}/content` | Page-by-page reconstructed viewer content |
| **Documents** | `DELETE /api/documents/{id}` | Cascade delete document, chunks, and stored PDF |
| **Search** | `POST /api/search` | Semantic, keyword, or hybrid search with Top-K & document filters |
| **Chat** | `POST /api/chat` | Grounded RAG Q&A or 5-node LangGraph research agent (`use_agent=true`) |
| **Memory** | `POST /api/conversations`, `GET /api/conversations`, `GET/PATCH/DELETE /api/conversations/{id}` | Manage user-isolated conversation history |
| **Research** | `POST /api/research/compare` | Side-by-side multi-document matrix & Facts/Inferences/Unverified synthesis |
| **Research** | `POST /api/research/summarize` | Consolidated multi-document summary with citations |
| **Evaluation** | `GET/POST /api/evaluation/datasets` | List or create curated evaluation benchmarks |
| **Evaluation** | `POST /api/evaluation/run`, `GET /api/evaluation/metrics` | Run real retrieval/RAG experiments and compare metrics |
| **Evaluation** | `PATCH /api/evaluation/results/{id}/human-review` | Record human faithfulness evaluation scores |

## 4. Completed Development Checklist

- [x] **Phase 1:** Project structure, FastAPI & React/Vite/Tailwind setup, PostgreSQL+pgvector schema, health diagnostics.
- [x] **Phase 2:** JWT auth + bcrypt + token revocation, multi-PDF upload, PyMuPDF extraction, duplicate & scanned-PDF detection.
- [x] **Phase 3:** Sentence Transformers embeddings, pgvector cosine similarity + hybrid keyword retrieval.
- [x] **Phase 4:** Grounded RAG pipeline, configurable LLM provider (`demo`, `openai`, `gemini`, `anthropic`, `ollama`), citation validator, prompt-injection defense.
- [x] **Phase 5:** 8-page responsive React + TypeScript + Tailwind SaaS UI with document viewer & separated evidence panel.
- [x] **Phase 6:** Multi-document comparison, consolidated summarization, LangGraph 5-node bounded research workflow, conversation memory isolation.
- [x] **Phase 7:** Evaluation dashboard with Recharts visualizations, curated benchmark runner, automated vs human review provenance, comprehensive pytest & Vitest suites.
- [x] **Phase 8:** Backend & frontend Dockerfiles, Nginx proxy, Docker Compose (`pgvector/pgvector:pg16`), GitHub Actions CI, README & interview guide.
