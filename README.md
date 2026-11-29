# InsightAI – Intelligent Research & Document Assistant

**Turn Documents Into Intelligence.**

InsightAI is a full-stack Retrieval-Augmented Generation (RAG) and multi-agent document research platform built with **FastAPI**, **React + TypeScript**, **PostgreSQL + pgvector**, **PyMuPDF**, **Sentence Transformers**, and **LangGraph**.

It enables users to upload multiple research PDFs, run semantic and hybrid search, ask evidence-backed questions with verified page citations, compare methodologies and findings across papers, and evaluate retrieval quality across configurations.

### Live Deployment (Railway)

- **Web Application:** https://frontend-production-f157fdfc.up.railway.app
- **API Docs (Swagger):** https://frontend-production-f157fdfc.up.railway.app/docs
- **Health Check:** https://frontend-production-f157fdfc.up.railway.app/api/health

---

## Core Features

- **Authentication & User Isolation:** Registration, login, logout (JWT `jti` revocation), bcrypt password hashing, user profile management, and strict per-user document/conversation isolation.
- **PDF Ingestion Pipeline:** Multi-PDF upload with progress tracking, size & `%PDF-` header validation, SHA-256 duplicate detection, PyMuPDF page-preserving extraction, scanned/image-only PDF (`ocr_required`) detection, and overlapping chunking via LangChain text splitters.
- **Semantic & Hybrid Search:** 384-dim Sentence Transformer embeddings (`all-MiniLM-L6-v2`), native `pgvector` cosine distance on PostgreSQL (with SQLite local dev/test fallback), and hybrid vector + keyword scoring.
- **Grounded RAG Engine:** Configurable LLM provider (`demo`, `openai`, `gemini`, `anthropic`, `ollama`), honest retrieval-backed Demo Mode when no API key is set, insufficient-evidence gate, automated citation validation, and prompt-injection neutralization.
- **Multi-Document Research & LangGraph Agent:** Side-by-side comparison matrix across objectives, methods, datasets, results, limitations, and conclusions—clearly separating *Directly Stated Facts*, *Cross-Source Inferences*, and *Unverified Information*—plus a bounded 5-node LangGraph workflow (`Planner → Retrieval → Analysis → Verification → Response`).
- **Evaluation Dashboard:** Runs real experiments measuring Precision@K, Recall@K, MRR, Citation Accuracy, Faithfulness (automated grounding proxy + human evaluation workflow), and Latency, visualized with Recharts.

---

## Architecture & Documentation

- [Architecture, Schema & API Reference](docs/ARCHITECTURE.md)
- [Technical & Placement Interview Guide](docs/INTERVIEW_GUIDE.md)
- [Environment Configuration Example](.env.example)

---

## Quick Start with Docker Compose (Recommended for PostgreSQL + pgvector)

1. Create your environment file:
   ```bash
   cp .env.example .env
   ```
   *(Edit `JWT_SECRET_KEY` and optionally set `LLM_PROVIDER` + your API key, or keep `LLM_PROVIDER=demo`.)*

2. Start PostgreSQL (`pgvector/pgvector:pg16`), FastAPI backend, and Nginx/React frontend:
   ```bash
   docker compose up --build -d
   ```

3. Access the application:
   - **Frontend:** `http://localhost:3000`
   - **Backend API Docs (Swagger):** `http://localhost:8000/docs`
   - **Health Check:** `http://localhost:8000/api/health`

---

## Local Development Setup (Without Docker)

### 1. Backend (FastAPI)

```bash
cp .env.example .env
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

> By default, local development falls back to `sqlite:///./insightai_dev.db` if `DATABASE_URL` is not pointed at PostgreSQL. Set `DATABASE_URL=postgresql+psycopg://...` in `.env` when using PostgreSQL + `pgvector`.

### 2. Frontend (React + Vite + Tailwind)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## Automated Testing Guide

### Backend (`pytest`)
Tests cover authentication & JWT revocation, multi-PDF upload, PyMuPDF extraction, duplicate/scanned PDF detection, cross-user access isolation, hybrid search, RAG citation validation, prompt-injection defense, rate limiting, LangGraph agent trace, and evaluation metrics.

```bash
cd backend
.venv/bin/pytest -v
```

### Frontend (`vitest` + TypeScript Build)
Tests cover landing page health rendering, authentication flows, and separated answer/evidence chat rendering.

```bash
cd frontend
npm test
npm run build
```

---

## Cloud Deployment Notes

- **Database:** Provision managed PostgreSQL 16 with the `pgvector` extension enabled (`CREATE EXTENSION IF NOT EXISTS vector;`).
- **Backend:** Deploy `backend/Dockerfile` to Render, Railway, Fly.io, Cloud Run, or ECS with `DATABASE_URL`, strong `JWT_SECRET_KEY`, `CORS_ORIGINS`, and LLM provider secrets injected as environment variables. Attach persistent storage or object storage if retaining raw PDFs across restarts.
- **Frontend:** Deploy `frontend/Dockerfile` (or serve `frontend/dist` on Vercel/Cloudflare Pages/Netlify with `VITE_API_BASE_URL` pointing to your backend API URL).
- **CI/CD:** GitHub Actions workflow in [.github/workflows/ci.yml](.github/workflows/ci.yml) runs backend `pytest` and frontend `vitest` + production `vite build` on every push and pull request.
