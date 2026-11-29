import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Cpu,
  Database,
  FileSearch,
  FileUp,
  GitCompare,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { SystemStatusBanner } from "../components/SystemStatusBanner";
import type { HealthResponse } from "../types/api";

interface LandingPageProps {
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  onNavigateAuth: (mode: "login" | "register") => void;
}

const FEATURES = [
  {
    icon: FileSearch,
    title: "Hybrid Semantic Search",
    description:
      "Combines Sentence Transformer vector similarity in pgvector with keyword scoring for precise passage retrieval.",
  },
  {
    icon: ShieldCheck,
    title: "Verified Citations & Safety",
    description:
      "Every answer is grounded in retrieved chunks with page numbers, citation checks, and prompt-injection defenses.",
  },
  {
    icon: GitCompare,
    title: "Multi-Document Comparison",
    description:
      "Compare methodologies, datasets, results, and limitations across multiple scientific papers side by side.",
  },
  {
    icon: Cpu,
    title: "LangGraph Research Agent",
    description:
      "5-node Planner, Retrieval, Analysis, Verification, and Response workflow for complex multi-step questions.",
  },
  {
    icon: BarChart3,
    title: "Built-In RAG Evaluation",
    description:
      "Measure Precision@K, Recall@K, MRR, citation accuracy, and latency across chunk sizes and retrieval strategies.",
  },
  {
    icon: Database,
    title: "Configurable Providers",
    description:
      "Supports OpenAI, Gemini, Anthropic, Ollama, or honest local retrieval-backed Demo Mode without vendor lock-in.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: FileUp,
    title: "Upload Research PDFs",
    detail: "PyMuPDF extracts clean page-indexed text, checks for duplicates, and flags scanned OCR-required files.",
  },
  {
    step: "02",
    icon: Layers,
    title: "Index & Retrieve",
    detail: "Overlapping chunks are embedded into 384-dim vectors and queried with cosine + keyword hybrid search.",
  },
  {
    step: "03",
    icon: BookOpen,
    title: "Verify & Compare",
    detail: "Inspect evidence-backed answers, expandable source passages, paper comparisons, and evaluation charts.",
  },
];

export function LandingPage({
  health,
  healthLoading,
  healthError,
  onRefreshHealth,
  onNavigateAuth,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">InsightAI</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateAuth("login")}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth("register")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-slate-800"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-6 py-14">
        {/* Hero */}
        <section className="space-y-6">
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            Intelligent Research &amp; Document Assistant
          </span>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Turn Documents Into Intelligence.
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-slate-600">
            Upload, explore, compare and understand your research documents with an AI-powered
            assistant that provides evidence-backed answers.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigateAuth("register")}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              Create Research Account
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth("login")}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Sign in to Workspace
            </button>
          </div>
        </section>

        {/* System Health */}
        <SystemStatusBanner
          health={health}
          loading={healthLoading}
          error={healthError}
          onRefresh={onRefreshHealth}
        />

        {/* How it works */}
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">How InsightAI Works</h2>
            <p className="mt-1 text-sm text-slate-500">
              Deterministic ingestion, hybrid vector retrieval, and verified citation synthesis.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map(({ step, icon: Icon, title, detail }) => (
              <div
                key={step}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold tracking-wider text-slate-400">
                    STEP {step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature highlights */}
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Core Capabilities</h2>
            <p className="mt-1 text-sm text-slate-500">
              Engineered for verifiable research workflows, not ungrounded chat.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Technology stack */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Architecture Stack
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              "React 18 + TypeScript",
              "Tailwind CSS",
              "FastAPI",
              "PostgreSQL + pgvector",
              "SQLAlchemy ORM",
              "PyMuPDF",
              "Sentence Transformers",
              "LangChain & LangGraph",
              "Docker Compose",
            ].map((tech) => (
              <span
                key={tech}
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
