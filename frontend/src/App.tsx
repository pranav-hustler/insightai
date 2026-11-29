import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchHealth } from "./api/client";
import { AppShell, type AppRoute } from "./components/AppShell";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { ChatPage } from "./pages/ChatPage";
import { ComparePage } from "./pages/ComparePage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { EvaluationPage } from "./pages/EvaluationPage";
import { LandingPage } from "./pages/LandingPage";
import { SettingsPage } from "./pages/SettingsPage";
import type { HealthResponse } from "./types/api";

function InsightAIWorkspace() {
  const { user, loading: authLoading, logout } = useAuth();
  const [authMode, setAuthMode] = useState<"landing" | "login" | "register">("landing");
  const [activeRoute, setActiveRoute] = useState<AppRoute>("dashboard");

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "Unknown error");
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading InsightAI...
      </div>
    );
  }

  if (!user) {
    if (authMode === "login" || authMode === "register") {
      return <AuthPage initialMode={authMode} onBack={() => setAuthMode("landing")} />;
    }
    return (
      <LandingPage
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={() => void loadHealth()}
        onNavigateAuth={(mode) => setAuthMode(mode)}
      />
    );
  }

  return (
    <AppShell
      user={user}
      activeRoute={activeRoute}
      onNavigate={setActiveRoute}
      onLogout={() => {
        void logout();
        setAuthMode("landing");
      }}
    >
      {activeRoute === "dashboard" && <DashboardPage onNavigate={setActiveRoute} />}
      {activeRoute === "documents" && <DocumentsPage />}
      {activeRoute === "chat" && <ChatPage />}
      {activeRoute === "compare" && <ComparePage />}
      {activeRoute === "evaluation" && <EvaluationPage />}
      {activeRoute === "settings" && <SettingsPage />}
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider>
      <InsightAIWorkspace />
    </AuthProvider>
  );
}

export default App;
