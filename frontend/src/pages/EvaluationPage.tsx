import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Loader2,
  Play,
  UserCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  listEvaluationDatasets,
  listEvaluationMetrics,
  runEvaluationExperiment,
  submitHumanEvaluation,
} from "../api/client";
import type { EvaluationDataset, EvaluationResult } from "../types/api";

export function EvaluationPage() {
  const [datasets, setDatasets] = useState<EvaluationDataset[]>([]);
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Experiment config state
  const [datasetId, setDatasetId] = useState<string>("");
  const [chunkSize, setChunkSize] = useState(700);
  const [chunkOverlap, setChunkOverlap] = useState(120);
  const [topK, setTopK] = useState(3);
  const [strategy, setStrategy] = useState<"hybrid" | "semantic" | "keyword">("hybrid");
  const [embeddingProvider, setEmbeddingProvider] = useState<
    "deterministic" | "sentence_transformers"
  >("deterministic");
  const [useUserDocs, setUseUserDocs] = useState(false);

  // Human review modal state
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [humanScore, setHumanScore] = useState(0.9);
  const [humanNotes, setHumanNotes] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ds, metrics] = await Promise.all([
        listEvaluationDatasets(),
        listEvaluationMetrics(),
      ]);
      setDatasets(ds);
      setResults(metrics);
      if (ds.length > 0 && !datasetId) {
        setDatasetId(ds[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load evaluation data.");
    } finally {
      setLoading(false);
    }
  }, [datasetId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await runEvaluationExperiment({
        dataset_id: datasetId || null,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        top_k: topK,
        strategy,
        embedding_provider: embeddingProvider,
        use_user_documents: useUserDocs,
      });
      setResults((prev) => [res, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation run failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitHumanReview = async (resultId: string) => {
    try {
      const updated = await submitHumanEvaluation(resultId, {
        human_faithfulness_score: humanScore,
        reviewer_notes: humanNotes,
      });
      setResults((prev) => prev.map((r) => (r.id === resultId ? updated : r)));
      setReviewingId(null);
      setHumanNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save human review.");
    }
  };

  const latest = results[0];
  const chartData = [...results]
    .slice(0, 8)
    .reverse()
    .map((r, idx) => ({
      name: `Run ${idx + 1} (${r.config_json.strategy}, K=${r.config_json.top_k})`,
      Precision: Number((r.precision_at_k * 100).toFixed(1)),
      Recall: Number((r.recall_at_k * 100).toFixed(1)),
      MRR: Number((r.mrr * 100).toFixed(1)),
      Citations: Number((r.citation_accuracy * 100).toFixed(1)),
      LatencyMs: r.avg_latency_ms,
    }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          RAG Evaluation Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Measure retrieval quality, citation accuracy, faithfulness, and latency across real
          executed experiments.
        </p>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          {
            label: "Precision@K",
            val: latest ? `${(latest.precision_at_k * 100).toFixed(1)}%` : "—",
            tag: "Automated",
          },
          {
            label: "Recall@K",
            val: latest ? `${(latest.recall_at_k * 100).toFixed(1)}%` : "—",
            tag: "Automated",
          },
          {
            label: "MRR",
            val: latest ? latest.mrr.toFixed(3) : "—",
            tag: "Automated",
          },
          {
            label: "Faithfulness",
            val: latest
              ? latest.details_json.human_evaluation?.human_faithfulness_score !== null &&
                latest.details_json.human_evaluation?.human_faithfulness_score !== undefined
                ? `${(latest.details_json.human_evaluation.human_faithfulness_score * 100).toFixed(1)}%`
                : latest.faithfulness_score !== null
                ? `${(latest.faithfulness_score * 100).toFixed(1)}%`
                : "—"
              : "—",
            tag:
              latest?.details_json.human_evaluation?.status === "reviewed"
                ? "Human Reviewed"
                : "Auto Proxy + Human",
          },
          {
            label: "Citation Accuracy",
            val: latest ? `${(latest.citation_accuracy * 100).toFixed(1)}%` : "—",
            tag: "Automated",
          },
          {
            label: "Avg Latency",
            val: latest ? `${latest.avg_latency_ms.toFixed(1)} ms` : "—",
            tag: "Automated",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className="mt-1.5 text-xl font-bold text-slate-900">{kpi.val}</div>
            <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
              {kpi.tag}
            </span>
          </div>
        ))}
      </div>

      {/* Run Experiment Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Run Benchmark Experiment</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Compare chunk sizes, overlap, Top-K, retrieval strategy, and embedding backend.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Dataset</label>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.items_json.length} queries)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Retrieval Strategy</label>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as "hybrid" | "semantic" | "keyword")}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="hybrid">Hybrid (Vector + Keyword)</option>
              <option value="semantic">Semantic Vector Only</option>
              <option value="keyword">Keyword Only</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Embedding Engine</label>
            <select
              value={embeddingProvider}
              onChange={(e) =>
                setEmbeddingProvider(e.target.value as "deterministic" | "sentence_transformers")
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="deterministic">Fast Local Hash Embeddings</option>
              <option value="sentence_transformers">SentenceTransformer (MiniLM-L6-v2)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Chunk Size (chars): {chunkSize}
            </label>
            <input
              type="number"
              min={150}
              max={3000}
              step={50}
              value={chunkSize}
              onChange={(e) => setChunkSize(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Chunk Overlap (chars): {chunkOverlap}
            </label>
            <input
              type="number"
              min={0}
              max={600}
              step={20}
              value={chunkOverlap}
              onChange={(e) => setChunkOverlap(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Top-K: {topK}</label>
            <input
              type="number"
              min={1}
              max={15}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={useUserDocs}
              onChange={(e) => setUseUserDocs(e.target.checked)}
              className="rounded border-slate-300"
            />
            Evaluate against my uploaded PDFs instead of the curated 3-paper benchmark corpus
          </label>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? "Executing..." : "Run Evaluation"}
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Recharts Visualizations */}
      {chartData.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              Retrieval &amp; Citation Quality Comparison (%)
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Precision" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Recall" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="MRR" fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="mb-4 text-sm font-semibold text-slate-900">
              Average Query Latency Across Configurations (ms)
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="LatencyMs" name="Latency (ms)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* Experiment Results Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recorded Experiment Runs</h2>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading experiments...</div>
        ) : results.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No experiments recorded yet. Click &ldquo;Run Evaluation&rdquo; above to generate real
            metrics.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Configuration</th>
                  <th className="px-5 py-3">P@K</th>
                  <th className="px-5 py-3">R@K</th>
                  <th className="px-5 py-3">MRR</th>
                  <th className="px-5 py-3">Faithfulness</th>
                  <th className="px-5 py-3">Latency</th>
                  <th className="px-5 py-3 text-right">Human Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((res) => {
                  const human = res.details_json.human_evaluation;
                  const reviewed = human?.status === "reviewed";
                  return (
                    <tr key={res.id}>
                      <td className="px-5 py-3.5 text-xs">
                        <div className="font-semibold text-slate-900">
                          {res.config_json.strategy} · K={res.config_json.top_k} · chunk=
                          {res.config_json.chunk_size}/{res.config_json.chunk_overlap}
                        </div>
                        <div className="text-slate-500">
                          {res.config_json.embedding_provider} · {res.config_json.total_chunks_indexed}{" "}
                          chunks
                        </div>
                      </td>
                      <td className="px-5 py-3.5">{(res.precision_at_k * 100).toFixed(1)}%</td>
                      <td className="px-5 py-3.5">{(res.recall_at_k * 100).toFixed(1)}%</td>
                      <td className="px-5 py-3.5">{res.mrr.toFixed(3)}</td>
                      <td className="px-5 py-3.5 text-xs">
                        {reviewed && human?.human_faithfulness_score !== null ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            {(human.human_faithfulness_score * 100).toFixed(0)}% (Human)
                          </span>
                        ) : (
                          <span className="text-slate-600">
                            {res.faithfulness_score !== null
                              ? `${(res.faithfulness_score * 100).toFixed(1)}% (Auto Proxy)`
                              : "Pending"}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs">{res.avg_latency_ms.toFixed(1)} ms</td>
                      <td className="px-5 py-3.5 text-right">
                        {reviewingId === res.id ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={1}
                              step={0.05}
                              value={humanScore}
                              onChange={(e) => setHumanScore(Number(e.target.value))}
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              value={humanNotes}
                              onChange={(e) => setHumanNotes(e.target.value)}
                              placeholder="Notes"
                              className="w-28 rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSubmitHumanReview(res.id)}
                              className="rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReviewingId(res.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            {reviewed ? "Update Score" : "Rate Faithfulness"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
