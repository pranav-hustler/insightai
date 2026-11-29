import { useCallback, useEffect, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteDocument,
  getDocumentContent,
  listDocuments,
  uploadDocumentsWithProgress,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import type {
  DocumentContentResponse,
  DocumentItem,
  DocumentUploadBatchResponse,
} from "../types/api";

export function DocumentsPage() {
  const { preferences } = useAuth();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadBatch, setUploadBatch] = useState<DocumentUploadBatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [viewerDoc, setViewerDoc] = useState<DocumentContentResponse | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listDocuments({
        search: search || undefined,
        status: statusFilter || undefined,
        date_from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
      });
      setDocs(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFrom]);

  useEffect(() => {
    void fetchDocs();
  }, [fetchDocs]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setUploadBatch(null);

    try {
      const result = await uploadDocumentsWithProgress(
        files,
        {
          chunkSize: preferences.chunkSize,
          chunkOverlap: preferences.chunkOverlap,
        },
        (pct) => setUploadProgress(pct)
      );
      setUploadBatch(result);
      await fetchDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleOpenViewer = async (docId: string) => {
    setViewerLoading(true);
    setError(null);
    try {
      const content = await getDocumentContent(docId);
      setViewerDoc(content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load document content.");
    } finally {
      setViewerLoading(false);
    }
  };

  const handleDelete = async (docId: string, filename: string) => {
    if (!window.confirm(`Delete "${filename}" and all indexed chunks?`)) return;
    try {
      await deleteDocument(docId);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      if (viewerDoc?.document_id === docId) {
        setViewerDoc(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Document Library</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload multi-page research PDFs for PyMuPDF extraction, chunking, and pgvector indexing.
        </p>
      </div>

      {/* Upload Dropzone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
          dragging
            ? "border-indigo-500 bg-indigo-50/50"
            : "border-slate-300 bg-white hover:border-slate-400"
        }`}
      >
        <input
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          disabled={uploading}
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900">
          {uploading
            ? `Uploading & indexing PDFs (${uploadProgress}%)...`
            : "Drop PDF research papers here, or click to select multiple files"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Chunk size: {preferences.chunkSize} chars · Overlap: {preferences.chunkOverlap} chars ·
          Duplicate &amp; scanned PDF detection enabled
        </p>

        {uploading && (
          <div className="mt-4 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-indigo-600 transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </label>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {uploadBatch && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>
              Upload Summary: {uploadBatch.uploaded_count} processed · {uploadBatch.duplicate_count}{" "}
              duplicate · {uploadBatch.failed_count} failed / OCR required
            </span>
            <button
              type="button"
              onClick={() => setUploadBatch(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {uploadBatch.results.map((r, i) => (
              <div
                key={`${r.filename}-${i}`}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-800">{r.filename}</span>
                <span className="text-slate-600">{r.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-slate-900"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-slate-900"
        >
          <option value="">All statuses</option>
          <option value="processed">Processed</option>
          <option value="ocr_required">OCR Required</option>
          <option value="failed">Failed</option>
        </select>

        <input
          type="date"
          aria-label="Filter uploaded after date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 outline-none focus:border-slate-900"
        />
      </div>

      {/* Document Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents...
          </div>
        ) : docs.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No documents match your filter. Upload PDFs above to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-5 py-3">Pages</th>
                  <th className="px-5 py-3">Chunks</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Uploaded</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-900">{doc.filename}</div>
                          <div className="text-xs text-slate-500">
                            {(doc.file_size_bytes / 1024).toFixed(1)} KB
                            {doc.error_message ? ` · ${doc.error_message}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{doc.page_count}</td>
                    <td className="px-5 py-3.5 text-slate-600">{doc.chunk_count}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          doc.status === "processed"
                            ? "bg-emerald-50 text-emerald-700"
                            : doc.status === "ocr_required"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {doc.status === "processed" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {doc.status === "processed" && (
                          <button
                            type="button"
                            onClick={() => void handleOpenViewer(doc.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(doc.id, doc.filename)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Document Viewer Modal */}
      {(viewerDoc || viewerLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {viewerDoc ? viewerDoc.filename : "Loading document..."}
                </h2>
                {viewerDoc && (
                  <p className="text-xs text-slate-500">
                    {viewerDoc.page_count} page(s) extracted
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewerDoc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {viewerLoading ? (
                <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading pages...
                </div>
              ) : (
                viewerDoc?.pages.map((page) => (
                  <div
                    key={page.page_number}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>Page {page.page_number}</span>
                      <span>{page.chunk_count} chunk(s)</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {page.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
