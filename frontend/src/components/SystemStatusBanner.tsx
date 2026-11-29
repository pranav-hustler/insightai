import { Activity, AlertCircle, CheckCircle2, Database, RefreshCw } from "lucide-react";
import type { HealthResponse } from "../types/api";

interface SystemStatusBannerProps {
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function SystemStatusBanner({
  health,
  loading,
  error,
  onRefresh,
}: SystemStatusBannerProps) {
  return (
    <section
      aria-label="System connectivity status"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Backend &amp; Database Connectivity
            </h2>
            <p className="text-xs text-slate-500">
              Live status from <code className="rounded bg-slate-100 px-1 py-0.5">/api/health</code>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Checking..." : "Refresh"}
        </button>
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Backend unreachable: {error}</span>
        </div>
      ) : health ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              API Status
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900 capitalize">
              {health.status} · v{health.version}
            </div>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              Database
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {health.database_status} ({health.database_dialect}
              {health.pgvector_enabled ? " + pgvector" : ""})
            </div>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <div className="text-xs font-medium text-slate-500">LLM Provider</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {health.llm_provider} ({health.llm_configured ? "configured" : "demo mode"})
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Connecting to FastAPI backend...</p>
      )}
    </section>
  );
}
