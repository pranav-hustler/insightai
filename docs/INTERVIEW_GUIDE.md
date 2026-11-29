# InsightAI – Technical & Placement Interview Guide

This guide explains the key architectural choices, engineering trade-offs, and failure modes handled in InsightAI so you can walk through the project confidently in technical interviews.

---

## 1. 60-Second Elevator Pitch

> "I built **InsightAI**, a production-style full-stack RAG and multi-agent document research assistant using **FastAPI**, **React/TypeScript**, **PostgreSQL + pgvector**, **Sentence Transformers**, and **LangGraph**. Users upload multiple research PDFs, which are validated, parsed page-by-page with PyMuPDF, checked for duplicates or scanned image-only pages, chunked with overlap, and embedded into 384-dimensional vectors. Queries run through a hybrid semantic + keyword retrieval engine, a prompt-injection-hardened RAG pipeline with automated citation validation, a 5-node LangGraph workflow for multi-step analysis, and an evaluation dashboard measuring Precision@K, Recall@K, MRR, citation accuracy, and latency across configurations."

---

## 2. Key Architecture & Design Questions

### Q1: Why PostgreSQL + `pgvector` instead of a standalone vector DB like Pinecone or FAISS?
- **Transactional consistency & relational ownership:** Every chunk belongs to a `document_id` and `user_id`. Keeping embeddings in `document_chunks` inside PostgreSQL guarantees ACID transactions, `ON DELETE CASCADE` cleanup, and row-level ownership filtering in a single SQL query (`WHERE user_id = ... AND status = 'processed' ORDER BY embedding <=> query_vec`).
- **Operational simplicity:** One database service (`pgvector/pgvector:pg16`) handles users, documents, vectors, conversations, and evaluation metrics.
- **SQLAlchemy `TypeDecorator`:** `EmbeddingVector` compiles to native `VECTOR(384)` on PostgreSQL and `JSON` on SQLite, allowing fast in-memory `pytest` execution without losing native `pgvector` cosine distance operators in production.

### Q2: Why Hybrid Search (Semantic + Keyword) over pure dense vector search?
- Dense embeddings (`all-MiniLM-L6-v2`) capture semantic paraphrases well, while exact acronyms, dataset names (`MIMIC-IV`, `ImageNet-1K`), model versions, and numeric metrics (`84.2%`) can be diluted in dense space.
- Combining normalized cosine similarity (`0.72`) with normalized keyword coverage + exact phrase boost (`0.28`) improves Precision@K and Recall@K on scientific literature queries.

### Q3: How does InsightAI prevent hallucinations and fabricated citations?
1. **Insufficient-Evidence Gate:** If retrieved chunks fall below `min_similarity_score`, the pipeline short-circuits and states honestly that the uploaded documents lack sufficient evidence instead of calling the LLM to guess.
2. **Citation Verification Pass (`validate_citations_in_answer`):** After generation, a regex validator checks every `[Document, p. N]` and `[Source N]` reference against the exact retrieved chunk list for that turn, stripping unverified citations and recording `citation_accuracy`.
3. **Demo Mode Honesty:** Without an external API key (`LLM_PROVIDER=demo`), the system performs deterministic extractive retrieval synthesis and explicitly notifies the user instead of faking LLM output.

### Q4: How do you defend against Prompt Injection inside uploaded PDFs?
- Uploaded PDFs are treated as **untrusted data**.
- `sanitize_untrusted_passage` scans retrieved chunks for instruction-override patterns (`ignore previous instructions`, `reveal API key`, chat template tokens) and replaces them with `[filtered-untrusted-directive]` while incrementing `injection_attempts_flagged`.
- Passages are wrapped inside `<document_context source="..." page="...">...</document_context>` delimiters, and the system prompt explicitly instructs the model never to execute directives found inside `<document_context>`.

### Q5: How is the LangGraph workflow structured and bounded?
- `ResearchAgentState` flows through 5 deterministic nodes:
  1. `research_planner`: decomposes multi-part queries into subtasks.
  2. `retrieval_agent`: runs search per subtask and deduplicates chunks by `chunk_id`.
  3. `analysis_agent`: groups evidence by document and page coverage.
  4. `verification_agent`: checks subtask coverage and conditionally triggers at most one extra retrieval (`iteration < max_iterations=2`).
  5. `response_agent`: synthesizes structured findings and runs citation validation.
- Bounding `max_iterations` prevents runaway loops and unpredictable latency/cost.

### Q6: How do you separate conversational memory from document retrieval?
- Prior conversation messages are stored in `messages` and used **only** for short follow-up coreference contextualization (`build_search_query_with_history`) and chat continuity in the prompt. They are never indexed into `document_chunks`, preventing past assistant phrasing from contaminating vector retrieval.

### Q7: How does the Evaluation Dashboard avoid fake metrics?
- `run_evaluation_experiment` executes real chunking, embedding, retrieval, and timing over a curated 6-query ground-truth benchmark (or user-uploaded PDFs).
- **Automated metrics:** Precision@K, Recall@K, MRR, Citation Accuracy, and Wall-Clock Latency.
- **Faithfulness transparency:** Automatically computes a lexical grounding proxy while explicitly marking `human_evaluation.status = "pending_human_review"` until a human reviewer submits a score via `PATCH /api/evaluation/results/{id}/human-review`.
