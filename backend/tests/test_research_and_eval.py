"""Multi-document comparison, LangGraph research agent, and evaluation engine tests."""

from fastapi.testclient import TestClient

from tests.conftest import make_pdf_bytes, register_and_login


def test_multi_doc_comparison_summarization_and_langgraph_agent(client: TestClient) -> None:
    token, _ = register_and_login(client, email="agent@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    paper_1 = make_pdf_bytes(
        [
            "Methodologies: Paper 1 proposes SparseRAG using BM25 + dense re-ranking on HotpotQA dataset.",
            "Results & Metrics: Achieved 79.4% F1 score. Limitations: high latency on 100k documents.",
        ]
    )
    paper_2 = make_pdf_bytes(
        [
            "Methodologies: Paper 2 proposes GraphRAG using entity-relationship graphs on MuSiQue dataset.",
            "Results & Metrics: Achieved 83.1% F1 score. Limitations: expensive graph construction step.",
        ]
    )

    up = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[
            ("files", ("sparse_rag.pdf", paper_1, "application/pdf")),
            ("files", ("graph_rag.pdf", paper_2, "application/pdf")),
        ],
    )
    ids = [r["document"]["id"] for r in up.json()["results"]]

    # Multi-doc comparison
    cmp_resp = client.post(
        "/api/research/compare",
        headers=headers,
        json={"document_ids": ids},
    )
    assert cmp_resp.status_code == 200, cmp_resp.text
    cmp_data = cmp_resp.json()
    assert len(cmp_data["documents"]) == 2
    assert len(cmp_data["matrix"]) >= 4
    assert "Facts Directly Stated" in cmp_data["consolidated_analysis"]

    # Summarization
    sum_resp = client.post(
        "/api/research/summarize",
        headers=headers,
        json={"document_ids": ids, "focus": "compare F1 score results and limitations"},
    )
    assert sum_resp.status_code == 200
    assert sum_resp.json()["document_count"] == 2
    assert len(sum_resp.json()["citations"]) >= 1

    # LangGraph 5-node research workflow via /api/chat?use_agent=true
    agent_resp = client.post(
        "/api/chat",
        headers=headers,
        json={
            "question": "Compare the methodologies, datasets, and limitations of both papers.",
            "document_ids": ids,
            "use_agent": True,
        },
    )
    assert agent_resp.status_code == 200, agent_resp.text
    agent_body = agent_resp.json()
    trace_nodes = [step["node"] for step in (agent_body["agent_trace"] or [])]
    assert "research_planner" in trace_nodes
    assert "retrieval_agent" in trace_nodes
    assert "analysis_agent" in trace_nodes
    assert "verification_agent" in trace_nodes
    assert "response_agent" in trace_nodes


def test_evaluation_runner_computes_real_metrics_and_human_review(client: TestClient) -> None:
    token, _ = register_and_login(client, email="eval@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Run hybrid vs semantic experiment on curated benchmark
    run_hybrid = client.post(
        "/api/evaluation/run",
        headers=headers,
        json={
            "chunk_size": 700,
            "chunk_overlap": 100,
            "top_k": 3,
            "strategy": "hybrid",
            "embedding_provider": "deterministic",
        },
    )
    assert run_hybrid.status_code == 201, run_hybrid.text
    res = run_hybrid.json()
    assert 0.0 <= res["precision_at_k"] <= 1.0
    assert 0.0 <= res["recall_at_k"] <= 1.0
    assert 0.0 <= res["mrr"] <= 1.0
    assert res["recall_at_k"] > 0.5
    assert res["avg_latency_ms"] >= 0.0
    assert res["details_json"]["human_evaluation"]["status"] == "pending_human_review"

    # Submit human faithfulness evaluation
    review = client.patch(
        f"/api/evaluation/results/{res['id']}/human-review",
        headers=headers,
        json={"human_faithfulness_score": 0.95, "reviewer_notes": "Verified all 6 citations."},
    )
    assert review.status_code == 200
    assert review.json()["details_json"]["human_evaluation"]["human_faithfulness_score"] == 0.95

    metrics_list = client.get("/api/evaluation/metrics", headers=headers)
    assert metrics_list.status_code == 200
    assert len(metrics_list.json()) == 1
