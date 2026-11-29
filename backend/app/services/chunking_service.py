"""Document text chunking preserving page numbers and sequential chunk indexes."""

from dataclasses import dataclass

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.services.pdf_service import ExtractedPage


@dataclass(frozen=True)
class TextChunk:
    """A single chunk ready for embedding and vector persistence."""

    content: str
    page_number: int
    chunk_index: int
    token_count: int


def estimate_token_count(text: str) -> int:
    """Approximate token count using whitespace-delimited words."""
    return len(text.split())


def chunk_pages(
    pages: list[ExtractedPage],
    chunk_size: int = 800,
    chunk_overlap: int = 120,
) -> list[TextChunk]:
    """Split extracted PDF pages into overlapping chunks while preserving page provenance."""
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive.")
    safe_overlap = max(0, min(chunk_overlap, chunk_size - 1))

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=safe_overlap,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks: list[TextChunk] = []
    global_idx = 0
    for page in pages:
        page_pieces = splitter.split_text(page.text)
        for piece in page_pieces:
            cleaned = piece.strip()
            if not cleaned:
                continue
            chunks.append(
                TextChunk(
                    content=cleaned,
                    page_number=page.page_number,
                    chunk_index=global_idx,
                    token_count=estimate_token_count(cleaned),
                )
            )
            global_idx += 1

    return chunks
