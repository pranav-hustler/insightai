import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const HEALTH_PAYLOAD = {
  status: "healthy",
  app_name: "InsightAI",
  version: "0.1.0",
  environment: "development",
  database_status: "connected",
  database_dialect: "sqlite",
  pgvector_enabled: false,
  llm_provider: "demo",
  llm_configured: false,
};

describe("InsightAI Frontend", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders landing page headline and live backend health status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(HEALTH_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<App />);

    expect(screen.getByText("Turn Documents Into Intelligence.")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/healthy · v0.1.0/i)).toBeInTheDocument();
      expect(screen.getByText(/connected \(sqlite\)/i)).toBeInTheDocument();
    });
  });

  it("navigates to Auth page, validates inputs, and signs into Dashboard", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/health")) {
        return new Response(JSON.stringify(HEALTH_PAYLOAD), { status: 200 });
      }
      if (url.endsWith("/api/auth/login")) {
        return new Response(
          JSON.stringify({
            access_token: "test-jwt-token",
            token_type: "bearer",
            user: {
              id: "u1",
              email: "ada@example.com",
              full_name: "Ada Lovelace",
              is_active: true,
              created_at: new Date().toISOString(),
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/documents") || url.includes("/api/conversations") || url.includes("/api/evaluation")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(screen.getByText("Sign in to InsightAI")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass123!" },
    });

    const submitButtons = screen.getAllByRole("button", { name: /^sign in$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText("Research Dashboard")).toBeInTheDocument();
      expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalled();
  });

  it("renders Chat page with separated answer and supporting evidence", async () => {
    localStorage.setItem("insightai_access_token", "valid-token");

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/health")) {
        return new Response(JSON.stringify(HEALTH_PAYLOAD), { status: 200 });
      }
      if (url.endsWith("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            id: "u1",
            email: "ada@example.com",
            full_name: "Ada Lovelace",
            is_active: true,
            created_at: new Date().toISOString(),
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/chat")) {
        return new Response(
          JSON.stringify({
            conversation_id: "c1",
            message_id: "m1",
            answer: "Hybrid RAG achieved 84.2% Recall@5 [paper.pdf, p. 1].",
            citations: [
              {
                source_index: 1,
                chunk_id: "ch1",
                document_id: "d1",
                document_name: "paper.pdf",
                page_number: 1,
                similarity_score: 0.91,
                excerpt: "Hybrid retrieval achieved 84.2% Recall@5.",
                verified: true,
              },
            ],
            insufficient_evidence: false,
            citation_accuracy: 1.0,
            unverified_citations_removed: 0,
            injection_attempts_flagged: 0,
            provider: "demo",
            model: "extractive-retrieval-demo",
            is_demo_mode: true,
            setup_notice: "Demo mode notice",
            latency_ms: 42,
            agent_trace: null,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Research Dashboard")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /ai research chat/i }));

    const input = await screen.findByPlaceholderText(/ask a question about your documents/i);
    fireEvent.change(input, { target: { value: "What Recall@5 was achieved?" } });
    fireEvent.click(screen.getByRole("button", { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText(/InsightAI Answer/i)).toBeInTheDocument();
      expect(screen.getByText(/Supporting Source Evidence \(1 passage\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Hybrid retrieval achieved 84.2% Recall@5./i)).toBeInTheDocument();
    });
  });
});
