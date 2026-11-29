import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LogOut, Save, Server } from "lucide-react";
import { fetchHealth, updateProfile } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { HealthResponse } from "../types/api";

export function SettingsPage() {
  const { user, setUser, preferences, updatePreferences, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  const [provider, setProvider] = useState(preferences.provider);
  const [model, setModel] = useState(preferences.model);
  const [topK, setTopK] = useState(preferences.topK);
  const [strategy, setStrategy] = useState(preferences.strategy);
  const [chunkSize, setChunkSize] = useState(preferences.chunkSize);
  const [chunkOverlap, setChunkOverlap] = useState(preferences.chunkOverlap);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      const updated = await updateProfile({ full_name: fullName.trim() });
      setUser(updated);
      setProfileSaved(true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = (e: FormEvent) => {
    e.preventDefault();
    updatePreferences({
      provider,
      model,
      topK,
      strategy,
      chunkSize,
      chunkOverlap,
    });
    setPrefsSaved(true);
    setTimeout(() => setPrefsSaved(false), 2000);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your profile, LLM provider preferences, and retrieval parameters.
        </p>
      </div>

      {/* User Profile */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-semibold text-slate-900">User Profile</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Email</label>
            <input
              type="email"
              value={user?.email ?? ""}
              disabled
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
            />
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <Save className="h-4 w-4" />
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
          {profileSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Saved
            </span>
          )}
        </div>
      </form>

      {/* Model & Retrieval Preferences */}
      <form
        onSubmit={handleSavePreferences}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-semibold text-slate-900">
          Model &amp; Retrieval Configuration
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          External API keys are read securely from backend environment variables (never stored in
          the browser).
        </p>

        {health && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <Server className="h-4 w-4 text-indigo-600" />
            <span>
              Server LLM status: <strong>{health.llm_provider}</strong> (
              {health.llm_configured
                ? "API key configured"
                : "Demo Mode active — configure API key in .env for external generation"}
              )
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Preferred Provider</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="demo">Demo Mode (Local Retrieval Synthesis)</option>
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="ollama">Ollama (Local)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Model Identifier</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Search Strategy
            </label>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as "hybrid" | "semantic" | "keyword")}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="hybrid">Hybrid (Semantic + Keyword)</option>
              <option value="semantic">Semantic Vector Only</option>
              <option value="keyword">Keyword Only</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Default Top-K</label>
            <input
              type="number"
              min={1}
              max={20}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Upload Chunk Size (chars)
            </label>
            <input
              type="number"
              min={200}
              max={3000}
              step={50}
              value={chunkSize}
              onChange={(e) => setChunkSize(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Upload Chunk Overlap (chars)
            </label>
            <input
              type="number"
              min={0}
              max={500}
              step={20}
              value={chunkOverlap}
              onChange={(e) => setChunkOverlap(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <Save className="h-4 w-4" />
            Save Preferences
          </button>
          {prefsSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Preferences updated
            </span>
          )}
        </div>
      </form>

      {/* Account Session */}
      <section className="rounded-xl border border-rose-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">Session</h2>
        <p className="mt-1 text-xs text-slate-500">
          Signing out revokes your active JWT token on the server.
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
        >
          <LogOut className="h-4 w-4" />
          Sign out of InsightAI
        </button>
      </section>
    </div>
  );
}
