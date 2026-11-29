import type {
  AuthResponse,
  ChatResponse,
  CompareDocumentsResponse,
  ConversationDetail,
  ConversationSummary,
  DocumentContentResponse,
  DocumentDetail,
  DocumentItem,
  DocumentUploadBatchResponse,
  EvaluationDataset,
  EvaluationResult,
  HealthResponse,
  SearchResponse,
  SummarizeDocumentsResponse,
  User,
} from "../types/api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const TOKEN_STORAGE_KEY = "insightai_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers ?? {});
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) {
        detail = errBody.detail;
      }
    } catch {
      // ignore non-JSON errors
    }
    throw new Error(detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/api/health");
}

export function registerUser(payload: {
  email: string;
  full_name: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: { email: string; password: string }): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function logoutUser(): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/api/auth/logout", {
    method: "POST",
  });
}

export function fetchCurrentUser(): Promise<User> {
  return apiRequest<User>("/api/auth/me");
}

export function updateProfile(payload: { full_name: string }): Promise<User> {
  return apiRequest<User>("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function listDocuments(params?: {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
}): Promise<DocumentItem[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.status) qs.set("status", params.status);
  if (params?.date_from) qs.set("date_from", params.date_from);
  if (params?.date_to) qs.set("date_to", params.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<DocumentItem[]>(`/api/documents${query}`);
}

export function getDocumentDetail(documentId: string): Promise<DocumentDetail> {
  return apiRequest<DocumentDetail>(`/api/documents/${documentId}`);
}

export function getDocumentContent(documentId: string): Promise<DocumentContentResponse> {
  return apiRequest<DocumentContentResponse>(`/api/documents/${documentId}/content`);
}

export function deleteDocument(documentId: string): Promise<void> {
  return apiRequest<void>(`/api/documents/${documentId}`, { method: "DELETE" });
}

export function uploadDocumentsWithProgress(
  files: File[],
  options: { chunkSize?: number; chunkOverlap?: number },
  onProgress: (percent: number) => void
): Promise<DocumentUploadBatchResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));

    const qs = new URLSearchParams();
    if (options.chunkSize) qs.set("chunk_size", String(options.chunkSize));
    if (options.chunkOverlap !== undefined) qs.set("chunk_overlap", String(options.chunkOverlap));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/api/documents/upload?${qs.toString()}`);

    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as DocumentUploadBatchResponse);
        } else {
          reject(new Error(parsed.detail || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(formData);
  });
}

export function searchDocuments(payload: {
  query: string;
  document_ids?: string[];
  top_k?: number;
  strategy?: "semantic" | "hybrid" | "keyword";
}): Promise<SearchResponse> {
  return apiRequest<SearchResponse>("/api/search", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendChatMessage(payload: {
  question: string;
  conversation_id?: string | null;
  document_ids?: string[];
  top_k?: number;
  strategy?: "semantic" | "hybrid" | "keyword";
  use_agent?: boolean;
  provider?: string;
  model?: string;
}): Promise<ChatResponse> {
  return apiRequest<ChatResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listConversations(): Promise<ConversationSummary[]> {
  return apiRequest<ConversationSummary[]>("/api/conversations");
}

export function createConversation(title = "New Research Session"): Promise<ConversationSummary> {
  return apiRequest<ConversationSummary>("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export function getConversation(conversationId: string): Promise<ConversationDetail> {
  return apiRequest<ConversationDetail>(`/api/conversations/${conversationId}`);
}

export function renameConversation(
  conversationId: string,
  title: string
): Promise<ConversationSummary> {
  return apiRequest<ConversationSummary>(`/api/conversations/${conversationId}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export function deleteConversation(conversationId: string): Promise<void> {
  return apiRequest<void>(`/api/conversations/${conversationId}`, { method: "DELETE" });
}

export function compareDocuments(payload: {
  document_ids: string[];
  dimensions?: string[];
  provider?: string;
  model?: string;
}): Promise<CompareDocumentsResponse> {
  return apiRequest<CompareDocumentsResponse>("/api/research/compare", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function summarizeDocuments(payload: {
  document_ids: string[];
  focus?: string;
  provider?: string;
  model?: string;
}): Promise<SummarizeDocumentsResponse> {
  return apiRequest<SummarizeDocumentsResponse>("/api/research/summarize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listEvaluationDatasets(): Promise<EvaluationDataset[]> {
  return apiRequest<EvaluationDataset[]>("/api/evaluation/datasets");
}

export function listEvaluationMetrics(): Promise<EvaluationResult[]> {
  return apiRequest<EvaluationResult[]>("/api/evaluation/metrics");
}

export function runEvaluationExperiment(payload: {
  dataset_id?: string | null;
  chunk_size: number;
  chunk_overlap: number;
  top_k: number;
  strategy: "semantic" | "hybrid" | "keyword";
  embedding_provider: "deterministic" | "sentence_transformers";
  use_user_documents: boolean;
}): Promise<EvaluationResult> {
  return apiRequest<EvaluationResult>("/api/evaluation/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitHumanEvaluation(
  resultId: string,
  payload: { human_faithfulness_score: number; reviewer_notes: string }
): Promise<EvaluationResult> {
  return apiRequest<EvaluationResult>(`/api/evaluation/results/${resultId}/human-review`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
