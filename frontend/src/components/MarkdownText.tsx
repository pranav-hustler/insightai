import type { ReactNode } from "react";

function renderInlineFormatting(text: string): ReactNode[] {
  // Highlight bold **...** and citation tags [...]
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\[\]]+,\s*p\.\s*\d+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (/^\[[^\[\]]+,\s*p\.\s*\d+\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={index} className="h-1" />;
        }
        if (trimmed.startsWith("#### ")) {
          return (
            <h4 key={index} className="pt-2 text-sm font-semibold text-slate-900">
              {trimmed.slice(5)}
            </h4>
          );
        }
        if (trimmed.startsWith("### ")) {
          return (
            <h3 key={index} className="pt-2 text-base font-semibold text-slate-900">
              {trimmed.slice(4)}
            </h3>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={index} className="flex gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <p className="flex-1">{renderInlineFormatting(trimmed.slice(2))}</p>
            </div>
          );
        }
        if (trimmed.startsWith("*") && trimmed.endsWith("*") && trimmed.length > 2) {
          return (
            <p key={index} className="text-xs italic text-slate-500">
              {trimmed.slice(1, -1)}
            </p>
          );
        }
        return <p key={index}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}
