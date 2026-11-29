"""Document upload, PyMuPDF extraction, duplicate/scanned detection, and user isolation tests."""

from fastapi.testclient import TestClient

from tests.conftest import make_pdf_bytes, register_and_login


def test_upload_multi_pdf_extracts_pages_and_chunks(client: TestClient) -> None:
    token, _ = register_and_login(client, email="uploader@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    pdf1 = make_pdf_bytes(
        [
            "Page 1 introduces Retrieval-Augmented Generation with dense vector indexes.",
            "Page 2 presents evaluation results showing 88.5% Recall@5 on SciFact.",
        ],
        title="RAG Paper",
    )
    pdf2 = make_pdf_bytes(["Graph neural networks improve molecular property prediction."])

    resp = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[
            ("files", ("rag_paper.pdf", pdf1, "application/pdf")),
            ("files", ("gnn_paper.pdf", pdf2, "application/pdf")),
        ],
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["uploaded_count"] == 2
    assert body["duplicate_count"] == 0
    assert body["failed_count"] == 0

    doc_id = body["results"][0]["document"]["id"]
    detail = client.get(f"/api/documents/{doc_id}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["page_count"] == 2
    assert detail.json()["chunks"][0]["page_number"] == 1

    viewer = client.get(f"/api/documents/{doc_id}/content", headers=headers)
    assert viewer.status_code == 200
    assert len(viewer.json()["pages"]) == 2


def test_duplicate_scanned_and_invalid_pdf_handling(client: TestClient) -> None:
    token, _ = register_and_login(client, email="edge@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    valid_pdf = make_pdf_bytes(["Sufficient research text for indexing on transformer models."])
    scanned_pdf = make_pdf_bytes([""])  # Empty image-only / no-text PDF

    r1 = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[("files", ("paper.pdf", valid_pdf, "application/pdf"))],
    )
    assert r1.status_code == 201
    assert r1.json()["uploaded_count"] == 1

    # Duplicate upload
    r2 = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[("files", ("paper_copy.pdf", valid_pdf, "application/pdf"))],
    )
    assert r2.status_code == 201
    assert r2.json()["duplicate_count"] == 1
    assert r2.json()["results"][0]["duplicate"] is True

    # Scanned / image-only PDF must report ocr_required, NOT processed
    r3 = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[("files", ("scanned.pdf", scanned_pdf, "application/pdf"))],
    )
    assert r3.status_code == 201
    assert r3.json()["results"][0]["status"] == "ocr_required"

    # Non-PDF bytes pretending to be PDF
    r4 = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[("files", ("malware.pdf", b"not a real pdf file", "application/pdf"))],
    )
    assert r4.status_code == 201
    assert r4.json()["failed_count"] == 1
    assert r4.json()["results"][0]["status"] == "failed"


def test_cross_user_document_isolation_and_delete(client: TestClient) -> None:
    token_a, _ = register_and_login(client, email="usera@example.com")
    token_b, _ = register_and_login(client, email="userb@example.com")

    pdf_a = make_pdf_bytes(["Confidential quantum algorithm benchmarks for User A."])
    up = client.post(
        "/api/documents/upload",
        headers={"Authorization": f"Bearer {token_a}"},
        files=[("files", ("secret_a.pdf", pdf_a, "application/pdf"))],
    )
    doc_id = up.json()["results"][0]["document"]["id"]

    # User B cannot list, view, or delete User A's document
    list_b = client.get("/api/documents", headers={"Authorization": f"Bearer {token_b}"})
    assert list_b.status_code == 200
    assert list_b.json() == []

    get_b = client.get(f"/api/documents/{doc_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert get_b.status_code == 404

    del_b = client.delete(f"/api/documents/{doc_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert del_b.status_code == 404

    # User A can delete their own document
    del_a = client.delete(f"/api/documents/{doc_id}", headers={"Authorization": f"Bearer {token_a}"})
    assert del_a.status_code == 204


def test_oversized_upload_and_rate_limit(client: TestClient, monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "0")
    get_settings.cache_clear()

    token, _ = register_and_login(client, email="limit@example.com")
    headers = {"Authorization": f"Bearer {token}"}
    pdf = make_pdf_bytes(["Test content for size validation."])

    too_big = client.post(
        "/api/documents/upload",
        headers=headers,
        files=[("files", ("big.pdf", pdf, "application/pdf"))],
    )
    assert too_big.status_code == 201
    assert too_big.json()["failed_count"] == 1
    assert "exceeds maximum" in too_big.json()["results"][0]["message"]

    # Rate limit check
    monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "25")
    monkeypatch.setenv("RATE_LIMIT_CHAT_PER_MINUTE", "2")
    get_settings.cache_clear()

    r1 = client.post("/api/chat", headers=headers, json={"question": "Q1"})
    r2 = client.post("/api/chat", headers=headers, json={"question": "Q2"})
    r3 = client.post("/api/chat", headers=headers, json={"question": "Q3"})
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
