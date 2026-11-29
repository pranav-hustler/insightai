"""PDF validation, metadata extraction, cleaning, and scanned-PDF detection via PyMuPDF."""

import hashlib
import re
from dataclasses import dataclass
from typing import Any

import pymupdf


@dataclass(frozen=True)
class ExtractedPage:
    """Extracted and cleaned text for a single PDF page (1-indexed)."""

    page_number: int
    text: str


@dataclass(frozen=True)
class PdfExtractionResult:
    """Structured outcome from extracting a PDF document."""

    page_count: int
    pages: list[ExtractedPage]
    metadata: dict[str, Any]
    is_ocr_required: bool
    total_chars: int


def compute_sha256(data: bytes) -> str:
    """Compute SHA-256 hex digest for duplicate document detection."""
    return hashlib.sha256(data).hexdigest()


def sanitize_filename(filename: str) -> str:
    """Strip directory traversal components and unsafe characters from a display filename."""
    base = filename.replace("\\", "/").split("/")[-1].strip()
    cleaned = re.sub(r"[^\w.\- ()]+", "_", base)
    return cleaned[:255] or "document.pdf"


def clean_extracted_text(raw_text: str) -> str:
    """Normalize extracted PDF text by removing control characters and excess whitespace."""
    if not raw_text:
        return ""
    # Remove null bytes and non-printable control chars except newline/tab
    text = raw_text.replace("\x00", "")
    text = re.sub(r"[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    # Rejoin soft-hyphenated words across line breaks
    text = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", text)
    # Collapse spaces/tabs within lines and limit blank lines
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def validate_pdf_bytes(data: bytes, max_size_bytes: int) -> None:
    """Validate non-empty size limit and PDF magic bytes."""
    if not data:
        raise ValueError("Uploaded file is empty.")
    if len(data) > max_size_bytes:
        max_mb = max_size_bytes / (1024 * 1024)
        raise ValueError(f"File exceeds maximum allowed size of {max_mb:.1f} MB.")
    if not data.lstrip()[:5].startswith(b"%PDF-"):
        raise ValueError("Invalid file format: file does not have a valid PDF header.")


def extract_pdf_pages(data: bytes) -> PdfExtractionResult:
    """Extract text and metadata from PDF bytes using PyMuPDF, detecting scanned PDFs."""
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Unable to parse PDF file: {exc}") from exc

    try:
        if doc.is_encrypted and not doc.authenticate(""):
            raise ValueError("Encrypted or password-protected PDFs are not supported.")

        page_count = len(doc)
        if page_count == 0:
            raise ValueError("PDF contains zero pages.")

        raw_meta = doc.metadata or {}
        metadata: dict[str, Any] = {
            "title": (raw_meta.get("title") or "").strip() or None,
            "author": (raw_meta.get("author") or "").strip() or None,
            "subject": (raw_meta.get("subject") or "").strip() or None,
            "creator": (raw_meta.get("creator") or "").strip() or None,
            "page_count": page_count,
        }

        pages: list[ExtractedPage] = []
        alnum_chars = 0
        for idx in range(page_count):
            page = doc.load_page(idx)
            cleaned = clean_extracted_text(page.get_text("text"))
            if cleaned:
                pages.append(ExtractedPage(page_number=idx + 1, text=cleaned))
                alnum_chars += sum(1 for ch in cleaned if ch.isalnum())

        # Scanned/image-only check: no meaningful extractable text across pages
        is_ocr_required = alnum_chars < 30 or len(pages) == 0

        return PdfExtractionResult(
            page_count=page_count,
            pages=pages,
            metadata=metadata,
            is_ocr_required=is_ocr_required,
            total_chars=alnum_chars,
        )
    finally:
        doc.close()
