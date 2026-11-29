export interface HealthResponse {
  status: string;
  app_name: string;
  version: string;
  environment: string;
  database_status: string;
  database_dialect: string;
  pgvector_enabled: boolean;
  llm_provider: string;
  llm_configured: boolean;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DocumentChunk {
  id: string;
  page_number: number;
  chunk_index: number;
  token_count: number;
  content: string;
}

export interface DocumentItem {
  id: string;
  filename: string;
  file_hash: string;
  file_size_bytes: number;
  page_count: number;
  status: "pending" | "processing" | "processed" | "ocr_required" | "failed" | string;
  error_message: string | null;
  metadata_json: Record<string, unknown>;
  chunk_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentItem {
  chunks: DocumentChunk[];
}

export interface DocumentPageContent {
  page_number: number;
  content: string;
  chunk_count: number;
}

export interface DocumentContentResponse {
  document_id: string;
  filename: string;
  page_count: number;
  pages: DocumentPageContent[];
}

export interface DocumentUploadItemResult {
  filename: string;
  status: string;
  duplicate: boolean;
  message: string;
  document: DocumentItem | null;
}

export interface DocumentUploadBatchResponse {
  uploaded_count: number;
  duplicate_count: number;
  failed_count: number;
  results: DocumentUploadItemResult[];
}

export interface SearchResultItem {
  chunk_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  chunk_index: number;
  content: string;
  semantic_score: number;
  keyword_score: number;
  combined_score: number;
}

export interface SearchResponse {
  query: string;
  strategy: string;
  total_results: number;
  retrieval_latency_ms: number;
  results: SearchResultItem[];
}

export interface CitationItem {
  source_index: number;
  chunk_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  similarity_score: number;
  excerpt: string;
  verified: boolean;
}

export interface AgentTraceStep {
  node: string;
  status: string;
  detail: string;
  iteration?: number;
  subtasks?: string[];
}

export interface ChatResponse {
  conversation_id: string;
  message_id: string;
  answer: string;
  citations: CitationItem[];
  insufficient_evidence: boolean;
  citation_accuracy: number;
  unverified_citations_removed: number;
  injection_attempts_flagged: number;
  provider: string;
  model: string;
  is_demo_mode: boolean;
  setup_notice: string | null;
  latency_ms: number;
  agent_trace: AgentTraceStep[] | null;
}

export interface ConversationSummary {
  id: string;
  title: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface MessageItem {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  citations_json: CitationItem[] | null;
  latency_ms: number | null;
  created_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: MessageItem[];
}

export interface ComparisonCell {
  document_id: string;
  document_name: string;
  dimension: string;
  summary: string;
  page_references: number[];
  verified_status: string;
}

export interface CompareDocumentsResponse {
  documents: { id: string; filename: string; page_count: number }[];
  dimensions: string[];
  matrix: ComparisonCell[];
  consolidated_analysis: string;
  citations: CitationItem[];
  provider: string;
  model: string;
  is_demo_mode: boolean;
  setup_notice: string | null;
  latency_ms: number;
}

export interface SummarizeDocumentsResponse {
  document_count: number;
  summary: string;
  citations: CitationItem[];
  provider: string;
  model: string;
  is_demo_mode: boolean;
  setup_notice: string | null;
  latency_ms: number;
}

export interface EvaluationDataset {
  id: string;
  name: string;
  description: string;
  items_json: Record<string, unknown>[];
  created_at: string;
}

export interface EvaluationResult {
  id: string;
  dataset_id: string;
  config_json: {
    chunk_size: number;
    chunk_overlap: number;
    top_k: number;
    strategy: string;
    embedding_provider: string;
    corpus_source: string;
    total_chunks_indexed: number;
  };
  precision_at_k: number;
  recall_at_k: number;
  mrr: number;
  faithfulness_score: number | null;
  citation_accuracy: number;
  avg_latency_ms: number;
  details_json: {
    avg_retrieval_latency_ms?: number;
    metric_provenance?: Record<string, string>;
    human_evaluation?: {
      status: string;
      human_faithfulness_score: number | null;
      reviewer_notes: string | null;
    };
    per_query?: Record<string, unknown>[];
  };
  created_at: string;
}

export interface UserPreferences {
  provider: string;
  model: string;
  topK: number;
  strategy: "hybrid" | "semantic" | "keyword";
  chunkSize: number;
  chunkOverlap: number;
}
