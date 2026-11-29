import { useEffect, useState } from "react";
import { AlertCircle, CheckSquare, GitCompare, Loader2, Sparkles, Square } from "lucide-react";
import { compareDocuments, listDocuments, summarizeDocuments } from "../api/client";
import { MarkdownText } from "../components/MarkdownText";
import { useAuth } from "../context/AuthContext";
import type {
  CompareDocumentsResponse,
  DocumentItem,
  SummarizeDocumentsResponse,
} from "../types/api";

export function ComparePage() {
  const { preferences } = useAuth();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focus, setFocus] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<CompareDocumentsResponse | null>(null);
  const [summary, setSummary] = useState<SummarizeDocumentsResponse | null>(null);

  useEffect(() => {
    listDocuments({ status: "processed" })
      .then((items) => setDocs(items))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load documents."))
      .finally(() => setLoading(false));
  }, []);

  const toggleDoc = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCompare = async () => {
    if (selectedIds.length < 2) {
      setError("Please select at least 2 processed documents to compare.");
      return;
    }
    setRunning(true);
    setError(null);
    setSummary(null);
    try {
      const res = await compareDocuments({
        document_ids: selectedIds,
        provider: preferences.provider !== "demo" ? preferences.provider : undefined,
        model: preferences.provider !== "demo" ? preferences.model : undefined,
      });
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleSummarize = async () => {
    if (selectedIds.length < 1) {
      setError("Please select at least 1 processed document to summarize.");
      return;
    }
    setRunning(true);
    setError(null);
    setComparison(null);
    try {
      const res = await summarizeDocuments({
        document_ids: selectedIds,
        focus: focus.trim() || undefined,
        provider: preferences.provider !== "demo" ? preferences.provider : undefined,
        model: preferences.provider !== "demo" ? preferences.model : undefined,
      });
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Summarization failed.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Multi-Document Comparison &amp; Synthesis
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Compare research objectives, methodologies, datasets, metrics, limitations, and conclusions.
        </p>
      </div>

      {/* Document Selection Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Select Processed Documents ({selectedIds.length} selected)
          </h2>
          {docs.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelectedIds(selectedIds.length === docs.length ? [] : docs.map((d) => d.id))
              }
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              {selectedIds.length === docs.length ? "Clear selection" : "Select all"}
            </button>
          )}
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading processed PDFs...</p>
        ) : docs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No processed documents found. Upload PDFs in Document Library first.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((doc) => {
              const checked = selectedIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={`flex items-center gap-2.5 rounded-lg border p-3 text-left text-sm transition ${
                    checked
                      ? "border-indigo-500 bg-indigo-50/50 text-slate-900"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-indigo-600" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{doc.filename}</div>
                    <div className="text-xs text-slate-500">{doc.page_count} pages</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={running || selectedIds.length < 2}
            onClick={() => void handleCompare()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
            Compare Selected ({selectedIds.length})
          </button>

          <input
            type="text"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="Optional summary focus (e.g., conflicting findings)..."
            className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
          />

          <button
            type="button"
            disabled={running || selectedIds.length < 1}
            onClick={() => void handleSummarize()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Consolidated Summary
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Comparison Matrix & Analysis */}
      {comparison && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Side-by-Side Comparison Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Dimension</th>
                    {comparison.documents.map((d) => (
                      <th key={d.id} className="px-5 py-3">
                        {d.filename}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.dimensions.map((dim) => (
                    <tr key={dim} className="align-top">
                      <td className="px-5 py-4 font-semibold text-slate-900">{dim}</td>
                      {comparison.documents.map((d) => {
                        const cell = comparison.matrix.find(
                          (m) => m.document_id === d.id && m.dimension === dim
                        );
                        return (
                          <td key={d.id} className="px-5 py-4 text-xs leading-relaxed text-slate-600">
                            {cell ? (
                              <div className="space-y-1.5">
                                <p>{cell.summary}</p>
                                <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                  p. {cell.page_references.join(", ")} · {cell.verified_status}
                                </span>
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="mb-3 text-base font-semibold text-slate-900">
              Consolidated Analysis (Facts vs. Inferences vs. Unverified)
            </h2>
            <MarkdownText content={comparison.consolidated_analysis} />
          </section>
        </div>
      )}

      {summary && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Consolidated Research Summary ({summary.document_count} documents)
            </h2>
            <span className="text-xs text-slate-400">{summary.latency_ms} ms</span>
          </div>
          <MarkdownText content={summary.summary} />
        </section>
      )}
    </div>
  );
}
