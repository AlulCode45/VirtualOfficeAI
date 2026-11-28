import React, { useState } from "react";

interface FormattedOutputProps {
  text: string;
  title?: string;
  compact?: boolean;
}

function renderInline(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      parts.push(<strong key={key++} className="md-strong">{raw.slice(2, -2)}</strong>);
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      parts.push(<code key={key++} className="md-code">{raw.slice(1, -1)}</code>);
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      parts.push(<em key={key++}>{raw.slice(1, -1)}</em>);
    }
    lastIdx = match.index + raw.length;
  }
  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts;
}

function renderMarkdownBlocks(text: string): React.ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      nodes.push(
        <div key={key++} className="md-pre-wrap">
          {lang && <div className="md-pre-lang">{lang}</div>}
          <pre className="md-pre"><code>{codeLines.join("\n")}</code></pre>
        </div>
      );
      continue;
    }

    // Horizontal divider
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      nodes.push(<hr key={key++} className="md-hr" />);
      i += 1;
      continue;
    }

    // Markdown table (| col1 | col2 |)
    if (trimmed.startsWith("|") && trimmed.endsWith("|") && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|") && lines[i].trim().endsWith("|")) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      nodes.push(
        <div key={key++} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((h, hi) => (
                  <th key={hi}>{renderInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      nodes.push(
        <div key={key++} className={`md-h md-h${level}`}>
          {renderInline(hMatch[2])}
        </div>
      );
      i += 1;
      continue;
    }

    // Checklist or numbered / bullet list items
    const checkMatch = trimmed.match(/^(?:[-*]|\d+\.)\s+\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      const checked = checkMatch[1].toLowerCase() === "x";
      nodes.push(
        <div key={key++} className="md-check-row">
          <span className={`md-checkbox ${checked ? "is-checked" : ""}`}>
            {checked ? "✓" : ""}
          </span>
          <div className="md-check-text">{renderInline(checkMatch[2])}</div>
        </div>
      );
      i += 1;
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (numMatch) {
      nodes.push(
        <div key={key++} className="md-list-row">
          <span className="md-list-num">{numMatch[1]}.</span>
          <div className="md-list-text">{renderInline(numMatch[2])}</div>
        </div>
      );
      i += 1;
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      nodes.push(
        <div key={key++} className="md-list-row">
          <span className="md-list-dot">&bull;</span>
          <div className="md-list-text">{renderInline(bulletMatch[1])}</div>
        </div>
      );
      i += 1;
      continue;
    }

    // Regular paragraph
    nodes.push(
      <p key={key++} className="md-p">
        {renderInline(trimmed)}
      </p>
    );
    i += 1;
  }

  return nodes;
}

export const FormattedOutput: React.FC<FormattedOutputProps> = ({ text, title, compact = false }) => {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <>
      <div className={`output-card ${compact ? "output-compact" : ""}`}>
        <div className="output-toolbar">
          <span className="output-tag">HASIL OUTPUT</span>
          <div className="output-actions">
            <button type="button" className="out-btn" onClick={handleCopy}>
              {copied ? "✓ Copied" : "Copy"}
            </button>
            <button type="button" className="out-btn" onClick={() => setExpanded(true)}>
              Perbesar &#8599;
            </button>
          </div>
        </div>
        <div className="output-body">{renderMarkdownBlocks(text)}</div>
      </div>

      {expanded && (
        <div className="output-reader-backdrop" onClick={() => setExpanded(false)}>
          <div
            className="output-reader-modal"
            role="dialog"
            aria-label="Detail Output Agent"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="popover-head">
              <div>
                <strong>{title || "Detail Output Agent"}</strong>
                <div className="cmd-sub">Tampilan baca penuh</div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" className="out-btn" onClick={handleCopy}>
                  {copied ? "✓ Copied" : "Copy Semua"}
                </button>
                <button type="button" className="icon-close" onClick={() => setExpanded(false)} aria-label="Tutup">
                  &times;
                </button>
              </div>
            </div>
            <div className="output-body output-reader-body">{renderMarkdownBlocks(text)}</div>
          </div>
        </div>
      )}
    </>
  );
};
