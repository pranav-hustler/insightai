import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Files,
  FileUp,
  GitCompare,
  MessageSquare,
  Search,
} from "lucide-react";
import {
  listConversations,
  listDocuments,
  listEvaluationMetrics,
  searchDocuments,
} from "../api/client";
import type { AppRoute } from "../components/AppShell";
import type {
  ConversationSummary,
  DocumentItem,
  EvaluationResult,
  SearchResultItem,
} from "../types/api";

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [convs, setConvs] = useState<ConversationSummary[]>([]);
  const [evals, setEvals] = useState<EvaluationResult[]>([]);
  const [loading, setLoading] = useState(true);

  const [quickQuery, setQuickQuery] = useState("");
  const [quickHits, setQuickHits] = useState<SearchResultItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    Promise.all([
      listDocuments().catch(() => []),
      listConversations().catch(() => []),
      listEvaluationMetrics().catch(() => []),
    ])
      .then(([d, c, e]) => {
        setDocs(d);
        setConvs(c);
        setEvals(e);
      })
      .finally(() => setLoading(false));
  }, []);

  const processedCount = docs.filter((d) => d.status === "processed").length;
  const latestEval = evals[0];

  const handleQuickSearch = async () => {
    if (!quickQuery.trim()) return;
    setSearching(true);
    try {
      const res = await searchDocuments({ query: quickQuery.trim(), top_k: 4, strategy: "hybrid" });
      setQuickHits(res.results);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Research Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Overview of your indexed papers, conversations, and retrieval workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("documents")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <FileUp className="h-4 w-4" />
            Upload PDFs
          </button>
          <button
            type="button"
            onClick={() => onNavigate("chat")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <MessageSquare className="h-4 w-4" />
            New Research Chat
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Uploaded Documents</span>
            <Files className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "—" : docs.length}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Processed &amp; Indexed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "—" : processedCount}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Conversations</span>
            <MessageSquare className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "—" : convs.length}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Latest Recall@K</span>
            <BarChart3 className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {latestEval ? `${(latestEval.recall_at_k * 100).toFixed(1)}%` : "No runs"}
          </div>
        </div>
      </div>

      {/* Quick Semantic Search Workspace */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Quick Semantic Search</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Inspect matching passages across your indexed PDFs before starting a full synthesis.
        </p>
        <div className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleQuickSearch();
              }}
              placeholder="Search across all processed PDFs (e.g., datasets used, limitations)..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleQuickSearch()}
            disabled={searching}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {searching ? "Searching..." : "Search"}
          </button>
        </div>

        {quickHits && (
          <div className="mt-4 space-y-2.5">
            {quickHits.length === 0 ? (
              <p className="text-sm text-slate-500">No matching passages found above threshold.</p>
            ) : (
              quickHits.map((hit) => (
                <div
                  key={hit.chunk_id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>
                      {hit.document_name} · Page {hit.page_number}
                    </span>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">
                      Score {hit.combined_score.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{hit.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Quick Actions & Recent Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Documents</h2>
            <button
              type="button"
              onClick={() => onNavigate("documents")}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View library <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {docs.length === 0 ? (
              <p className="text-sm text-slate-500">
                No documents uploaded yet. Upload research PDFs to begin.
              </p>
            ) : (
              docs.slice(0, 5).map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{doc.filename}</p>
                    <p className="text-xs text-slate-500">
                      {doc.page_count} pages · {doc.chunk_count} chunks
                    </p>
                  </div>
                  <span
                    className={`ml-3 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      doc.status === "processed"
                        ? "bg-emerald-50 text-emerald-700"
                        : doc.status === "ocr_required"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {doc.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Research Workspace</h2>
            <button
              type="button"
              onClick={() => onNavigate("compare")}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Compare papers <GitCompare className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {convs.length === 0 ? (
              <p className="text-sm text-slate-500">
                No conversations yet. Start a Q&amp;A session or run the LangGraph research agent.
              </p>
            ) : (
              convs.slice(0, 5).map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onNavigate("chat")}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-left transition hover:border-slate-200"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{conv.title}</p>
                    <p className="text-xs text-slate-500">{conv.message_count} messages</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
