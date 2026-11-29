import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  listDocuments,
  renameConversation,
  sendChatMessage,
} from "../api/client";
import { MarkdownText } from "../components/MarkdownText";
import { useAuth } from "../context/AuthContext";
import type {
  AgentTraceStep,
  CitationItem,
  ConversationSummary,
  DocumentItem,
  MessageItem,
} from "../types/api";

interface ChatTurnExtra {
  setup_notice?: string | null;
  provider?: string;
  model?: string;
  is_demo_mode?: boolean;
  insufficient_evidence?: boolean;
  agent_trace?: AgentTraceStep[] | null;
}

export function ChatPage() {
  const { preferences } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [extrasByMsgId, setExtrasByMsgId] = useState<Record<string, ChatTurnExtra>>({});

  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [strategy, setStrategy] = useState<"hybrid" | "semantic" | "keyword">(preferences.strategy);
  const [useAgent, setUseAgent] = useState<boolean>(false);

  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});

  const loadSidebar = useCallback(async () => {
    const [convs, docList] = await Promise.all([
      listConversations().catch(() => []),
      listDocuments({ status: "processed" }).catch(() => []),
    ]);
    setConversations(convs);
    setDocs(docList);
  }, []);

  useEffect(() => {
    void loadSidebar();
  }, [loadSidebar]);

  const handleSelectConversation = async (convId: string) => {
    setActiveConvId(convId);
    setError(null);
    try {
      const detail = await getConversation(convId);
      setMessages(detail.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversation.");
    }
  };

  const handleNewConversation = async () => {
    try {
      const conv = await createConversation("New Research Session");
      setConversations((prev) => [conv, ...prev]);
      setActiveConvId(conv.id);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create conversation.");
    }
  };

  const handleRename = async (convId: string) => {
    if (!editTitle.trim()) return;
    try {
      const updated = await renameConversation(convId, editTitle.trim());
      setConversations((prev) => prev.map((c) => (c.id === convId ? updated : c)));
      setEditingConvId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed.");
    }
  };

  const handleDeleteConv = async (convId: string) => {
    try {
      await deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const toggleDocFilter = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    setQuestion("");

    const optimisticUser: MessageItem = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: trimmed,
      citations_json: null,
      latency_ms: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const resp = await sendChatMessage({
        question: trimmed,
        conversation_id: activeConvId,
        document_ids: selectedDocIds.length > 0 ? selectedDocIds : undefined,
        top_k: preferences.topK,
        strategy,
        use_agent: useAgent,
        provider: preferences.provider !== "demo" ? preferences.provider : undefined,
        model: preferences.provider !== "demo" ? preferences.model : undefined,
      });

      setActiveConvId(resp.conversation_id);
      const assistantMsg: MessageItem = {
        id: resp.message_id,
        role: "assistant",
        content: resp.answer,
        citations_json: resp.citations,
        latency_ms: resp.latency_ms,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setExtrasByMsgId((prev) => ({
        ...prev,
        [resp.message_id]: {
          setup_notice: resp.setup_notice,
          provider: resp.provider,
          model: resp.model,
          is_demo_mode: resp.is_demo_mode,
          insufficient_evidence: resp.insufficient_evidence,
          agent_trace: resp.agent_trace,
        },
      }));
      await loadSidebar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate answer.");
    } finally {
      setSending(false);
    }
  };

  const handleCopy = (msgId: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col gap-4 lg:flex-row">
      {/* Conversation Sidebar */}
      <aside className="flex w-full shrink-0 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-xs lg:w-72">
        <button
          type="button"
          onClick={() => void handleNewConversation()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New Conversation
        </button>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-slate-400">
              No saved conversations yet
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition ${
                  activeConvId === conv.id
                    ? "bg-slate-100 font-medium text-slate-900"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {editingConvId === conv.id ? (
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onBlur={() => void handleRename(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleRename(conv.id);
                    }}
                    autoFocus
                    className="w-full rounded border border-slate-300 px-2 py-0.5 text-xs"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSelectConversation(conv.id)}
                      className="min-w-0 flex-1 truncate text-left"
                    >
                      {conv.title}
                    </button>
                    <div className="ml-1 hidden shrink-0 items-center gap-1 group-hover:flex">
                      <button
                        type="button"
                        aria-label="Rename conversation"
                        onClick={() => {
                          setEditingConvId(conv.id);
                          setEditTitle(conv.title);
                        }}
                        className="rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete conversation"
                        onClick={() => void handleDeleteConv(conv.id)}
                        className="rounded p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Pane */}
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Top Controls: Document Filter + Agent & Strategy Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">Scope:</span>
            <button
              type="button"
              onClick={() => setSelectedDocIds([])}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                selectedDocIds.length === 0
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All PDFs ({docs.length})
            </button>
            {docs.map((doc) => {
              const active = selectedDocIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDocFilter(doc.id)}
                  className={`max-w-[160px] truncate rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                  title={doc.filename}
                >
                  {doc.filename}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <select
              aria-label="Retrieval strategy"
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as "hybrid" | "semantic" | "keyword")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <option value="hybrid">Hybrid Search</option>
              <option value="semantic">Semantic Only</option>
              <option value="keyword">Keyword Only</option>
            </select>

            <button
              type="button"
              onClick={() => setUseAgent((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                useAgent
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              LangGraph Agent {useAgent ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <Bot className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Ask Research Questions Across Your Documents
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Every generated response is separated from its supporting evidence with verifiable
                document names and page numbers.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const citations: CitationItem[] = msg.citations_json ?? [];
              const extra = extrasByMsgId[msg.id];
              const isEvidenceOpen = expandedEvidence[msg.id] ?? true;

              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-2xl rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="space-y-3">
                  {/* Generated Response Card */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          InsightAI Answer
                        </span>
                        {extra?.is_demo_mode && (
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                            Demo Mode (Retrieval Synthesis)
                          </span>
                        )}
                        {msg.latency_ms !== null && (
                          <span className="text-[11px] text-slate-400">{msg.latency_ms} ms</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>

                    {extra?.setup_notice && (
                      <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
                        {extra.setup_notice}
                      </div>
                    )}

                    <MarkdownText content={msg.content} />

                    {extra?.agent_trace && extra.agent_trace.length > 0 && (
                      <div className="mt-4 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3">
                        <div className="mb-1.5 text-xs font-semibold text-indigo-900">
                          LangGraph Research Workflow Trace
                        </div>
                        <div className="space-y-1">
                          {extra.agent_trace.map((step, i) => (
                            <div key={i} className="text-xs text-indigo-800">
                              <span className="font-mono font-semibold">{step.node}</span>:{" "}
                              {step.detail}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Visually Separated Supporting Evidence Panel */}
                  {citations.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedEvidence((prev) => ({
                            ...prev,
                            [msg.id]: !isEvidenceOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between text-xs font-semibold text-slate-700"
                      >
                        <span className="flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-indigo-600" />
                          Supporting Source Evidence ({citations.length} passage
                          {citations.length > 1 ? "s" : ""})
                        </span>
                        {isEvidenceOpen ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      {isEvidenceOpen && (
                        <div className="mt-3 space-y-2">
                          {citations.map((cit) => (
                            <div
                              key={cit.chunk_id}
                              className="rounded-lg border border-slate-200 bg-white p-3"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800">
                                  [{cit.source_index}] {cit.document_name} · Page {cit.page_number}
                                </span>
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  Relevance {(cit.similarity_score * 100).toFixed(0)}%
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                                {cit.excerpt}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {useAgent
                  ? "Running 5-node LangGraph research workflow..."
                  : "Retrieving evidence & verifying citations..."}
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={(e) => void handleSend(e)} className="border-t border-slate-200 p-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your documents (e.g., Compare methodologies and limitations)..."
              className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              disabled={sending || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
