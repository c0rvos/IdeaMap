import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Check,
  Code2,
  Copy,
  Eye,
  FileCode,
  FileText,
  Table,
  WrapText,
} from "lucide-react";
import { detectDocType, type DocType } from "../docReader";
import { getBlob } from "../blobs";
import { IconButton } from "./ui";

type Props = {
  name: string;
  type: string;
  url?: string;
  blobKey?: string;
};

/** Very large files render in slices so the viewer stays responsive. */
const LINE_CAP = 3000;
const ROW_CAP = 1000;

const TYPE_LABEL: Record<DocType, string> = {
  pdf: "PDF",
  markdown: "Markdown",
  code: "Code",
  text: "Text",
  json: "JSON",
  csv: "CSV",
  tsv: "TSV",
  html: "HTML",
  xml: "XML",
  unsupported: "File",
};

async function readText(url?: string, blobKey?: string): Promise<string> {
  if (blobKey) {
    const blob = await getBlob(blobKey);
    if (blob) return blob.text();
  }
  if (url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.text();
  }
  throw new Error("No file to read");
}

/* ---------- CSV / TSV ---------- */

/** Handles quoted cells, escaped quotes and line breaks inside quotes. */
function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") {
      quoted = true;
    } else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0]?.trim() !== "");
}

const NUMERIC = /^[-+]?[\d,]*\.?\d+(e[-+]?\d+)?%?$/i;

/* ---------- Markdown (rendered as React elements, never as raw HTML) ---------- */

const SAFE_HREF = /^(https?:\/\/|mailto:|#)/i;
const INLINE =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(!?\[[^\]\n]*\]\([^)\s]+\))|(\*[^*\s][^*\n]*\*)/g;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function inline(text: string, base: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    const s = m[0];
    const key = `${base}-${n++}`;
    if (at > last) out.push(text.slice(last, at));
    if (s.startsWith("`")) out.push(<code key={key}>{s.slice(1, -1)}</code>);
    else if (s.startsWith("**"))
      out.push(<strong key={key}>{inline(s.slice(2, -2), key)}</strong>);
    else if (s.startsWith("~~"))
      out.push(<del key={key}>{inline(s.slice(2, -2), key)}</del>);
    else if (s.startsWith("![")) {
      const alt = s.slice(2, s.indexOf("]"));
      out.push(
        <span key={key} className="md-image">
          {alt || "image"}
        </span>,
      );
    } else if (s.startsWith("[")) {
      const close = s.indexOf("](");
      const label = s.slice(1, close);
      const href = s.slice(close + 2, -1);
      out.push(
        SAFE_HREF.test(href) ? (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {inline(label, key)}
          </a>
        ) : (
          label
        ),
      );
    } else out.push(<em key={key}>{inline(s.slice(1, -1), key)}</em>);
    last = at + s.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const startsBlock = (l: string) =>
  /^\s*(```|~~~)/.test(l) ||
  /^#{1,6}\s/.test(l) ||
  /^\s*>/.test(l) ||
  LIST_ITEM.test(l) ||
  HR.test(l);

const splitRow = (l: string) =>
  l
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

function renderMarkdown(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)/);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1]))
        buf.push(lines[i++]);
      i++;
      out.push(
        <pre key={k++} className="md-code" data-lang={fence[2] || undefined}>
          <code>{buf.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      const Tag = `h${heading[1].length}` as "h1";
      out.push(<Tag key={k}>{inline(heading[2], `h${k}`)}</Tag>);
      k++;
      i++;
      continue;
    }

    if (HR.test(line)) {
      out.push(<hr key={k++} />);
      i++;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]))
        buf.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(<blockquote key={k++}>{renderMarkdown(buf.join("\n"))}</blockquote>);
      continue;
    }

    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])
    ) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map((c) =>
        c.endsWith(":") ? (c.startsWith(":") ? "center" : "right") : undefined,
      );
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim())
        body.push(splitRow(lines[i++]));
      const key = k++;
      out.push(
        <div key={key} className="md-table-wrap">
          <table>
            <thead>
              <tr>
                {head.map((h, c) => (
                  <th key={c} style={{ textAlign: align[c] }}>
                    {inline(h, `t${key}h${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri}>
                  {head.map((_, c) => (
                    <td key={c} style={{ textAlign: align[c] }}>
                      {inline(r[c] ?? "", `t${key}r${ri}c${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const first = line.match(LIST_ITEM);
    if (first) {
      const ordered = /\d/.test(first[2]);
      const items: { depth: number; text: string; task?: boolean; done?: boolean }[] = [];
      while (i < lines.length) {
        const m = lines[i].match(LIST_ITEM);
        if (!m || HR.test(lines[i])) break;
        const task = m[3].match(/^\[( |x|X)\]\s+(.*)$/);
        items.push({
          depth: Math.floor(m[1].replace(/\t/g, "  ").length / 2),
          text: task ? task[2] : m[3],
          task: !!task,
          done: task ? task[1] !== " " : false,
        });
        i++;
      }
      const key = k++;
      const List = ordered ? "ol" : "ul";
      out.push(
        <List key={key} className="md-list">
          {items.map((it, n) => (
            <li
              key={n}
              className={it.task ? "md-task" : undefined}
              style={it.depth ? { marginLeft: it.depth * 20 } : undefined}
            >
              {it.task && (
                <input type="checkbox" checked={it.done} readOnly tabIndex={-1} />
              )}
              {inline(it.text, `l${key}-${n}`)}
            </li>
          ))}
        </List>,
      );
      continue;
    }

    const buf = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i]))
      buf.push(lines[i++]);
    out.push(<p key={k}>{inline(buf.join(" "), `p${k}`)}</p>);
    k++;
  }
  return out;
}

/* ---------- Viewer ---------- */

export function DocumentViewer({ name, type, url, blobKey }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"preview" | "source">("preview");
  const [showAll, setShowAll] = useState(false);

  const docType: DocType = useMemo(
    () => detectDocType(name, type),
    [name, type],
  );
  const [wrap, setWrap] = useState(
    docType === "text" || docType === "markdown",
  );

  // Once a stored file exists its URL changes (undefined -> blob:), which must not reload it.
  const source = blobKey || url;
  useEffect(() => {
    let alive = true;
    if (docType === "pdf") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    readText(url, blobKey)
      .then((text) => {
        if (!alive) return;
        setContent(text.replace(/^\uFEFF/, ""));
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setError("Could not read this document as text.");
        setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, docType]);

  const text = content ?? "";
  const isTable = docType === "csv" || docType === "tsv";
  const showTable = isTable && mode === "preview";
  const showMarkdown = docType === "markdown" && mode === "preview";

  const rows = useMemo(
    () => (showTable ? parseDelimited(text, docType === "tsv" ? "\t" : ",") : []),
    [showTable, text, docType],
  );
  const formattedJson = useMemo(() => {
    if (docType !== "json" || content === null) return null;
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return null;
    }
  }, [docType, content]);
  const codeText =
    docType === "json" && mode === "preview" && formattedJson !== null
      ? formattedJson
      : text;
  const codeLines = useMemo(() => {
    if (showTable || showMarkdown) return [];
    const all = codeText.split(/\r?\n/);
    if (all.length > 1 && all[all.length - 1] === "") all.pop();
    return all;
  }, [showTable, showMarkdown, codeText]);
  const markdown = useMemo(
    () => (showMarkdown ? renderMarkdown(text) : null),
    [showMarkdown, text],
  );

  const copyContent = () => {
    const value = showTable || showMarkdown ? text : codeText;
    if (!value) return;
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => undefined);
  };

  if (docType === "pdf") {
    if (!url) {
      return (
        <div className="viewer-empty">
          <p className="muted-text">Preparing PDF…</p>
        </div>
      );
    }
    return (
      <iframe
        className="media-frame media-frame-pdf"
        title={name}
        src={`${url}#view=FitH&toolbar=1&navpanes=0`}
      />
    );
  }

  if (loading) {
    return (
      <div className="viewer-empty">
        <p className="muted-text">Reading document…</p>
      </div>
    );
  }

  if (error || content === null) {
    return (
      <div className="viewer-empty">
        <FileText size={36} strokeWidth={1.4} />
        <p>{error || "No preview available for this document."}</p>
      </div>
    );
  }

  if (!content.trim()) {
    return (
      <div className="viewer-empty">
        <FileText size={36} strokeWidth={1.4} />
        <p>This file is empty.</p>
      </div>
    );
  }

  const Icon = showTable ? Table : FileCode;
  const hasToggle =
    docType === "markdown" || isTable || (docType === "json" && formattedJson !== null);
  const previewLabel = isTable ? "Table" : docType === "json" ? "Formatted" : "Preview";
  const sourceLabel = docType === "json" ? "Original" : isTable ? "Raw" : "Source";
  const ToggleIcon = isTable ? Table : Eye;

  const columns = showTable ? Math.max(0, ...rows.map((r) => r.length)) : 0;
  const headers = rows[0] ?? [];
  const allBody = rows.slice(1);
  const bodyRows = showAll ? allBody : allBody.slice(0, ROW_CAP);
  const numeric = showTable
    ? Array.from({ length: columns }, (_, c) => {
        const sample = allBody
          .slice(0, 200)
          .map((r) => (r[c] ?? "").trim())
          .filter(Boolean);
        return sample.length > 0 && sample.every((v) => NUMERIC.test(v));
      })
    : [];

  const shownLines = showAll ? codeLines : codeLines.slice(0, LINE_CAP);
  const digits = String(codeLines.length).length;

  const meta = showTable
    ? `${Math.max(0, rows.length - 1).toLocaleString()} rows · ${columns} columns`
    : showMarkdown
      ? `${text.split(/\s+/).filter(Boolean).length.toLocaleString()} words`
      : `${codeLines.length.toLocaleString()} lines`;

  return (
    <div className="doc-preview">
      <div className="doc-toolbar">
        <span className="doc-badge-pill">
          <Icon size={13} /> {docType === "code" ? name.split(".").pop()?.toUpperCase() : TYPE_LABEL[docType]}
        </span>
        <span className="doc-meta">{meta}</span>
        {docType === "json" && formattedJson === null && (
          <span className="doc-meta doc-warn">Not valid JSON, showing the original</span>
        )}
        <span className="doc-spacer" />
        {hasToggle && (
          <div className="doc-seg" role="group" aria-label="View">
            <button
              type="button"
              aria-pressed={mode === "preview"}
              onClick={() => setMode("preview")}
            >
              <ToggleIcon size={12} /> {previewLabel}
            </button>
            <button
              type="button"
              aria-pressed={mode === "source"}
              onClick={() => setMode("source")}
            >
              <Code2 size={12} /> {sourceLabel}
            </button>
          </div>
        )}
        {!showTable && !showMarkdown && (
          <IconButton
            label={wrap ? "Turn off line wrap" : "Wrap long lines"}
            active={wrap}
            aria-pressed={wrap}
            onClick={() => setWrap((w) => !w)}
          >
            <WrapText size={16} />
          </IconButton>
        )}
        <button
          className="button secondary small"
          onClick={copyContent}
          type="button"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : docType === "code" ? "Copy code" : "Copy"}
        </button>
      </div>

      {showMarkdown && <article className="doc-markdown">{markdown}</article>}

      {showTable && (
        <div className="doc-table-scroll">
          <table className="doc-table">
            <thead>
              <tr>
                <th className="row-num">#</th>
                {Array.from({ length: columns }, (_, c) => (
                  <th key={c} className={numeric[c] ? "is-num" : undefined}>
                    {(headers[c] ?? "").trim()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, r) => (
                <tr key={r}>
                  <td className="row-num">{r + 1}</td>
                  {Array.from({ length: columns }, (_, c) => (
                    <td
                      key={c}
                      className={numeric[c] ? "is-num" : undefined}
                      title={row[c]?.trim() || undefined}
                    >
                      {(row[c] ?? "").trim()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!showAll && allBody.length > ROW_CAP && (
            <div className="doc-more">
              <span>
                Showing the first {ROW_CAP.toLocaleString()} of{" "}
                {allBody.length.toLocaleString()} rows
              </span>
              <button
                type="button"
                className="button secondary small"
                onClick={() => setShowAll(true)}
              >
                Show all rows
              </button>
            </div>
          )}
        </div>
      )}

      {!showTable && !showMarkdown && (
        <div
          className="doc-code-scroll"
          style={{ "--digits": digits } as CSSProperties}
        >
          <div className={`doc-code${wrap ? " is-wrap" : ""}`}>
            {shownLines.map((line, i) => (
              <div key={i} className="doc-line">
                <span className="doc-ln" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="doc-line-text">{line}</span>
              </div>
            ))}
          </div>
          {!showAll && codeLines.length > LINE_CAP && (
            <div className="doc-more">
              <span>
                Showing the first {LINE_CAP.toLocaleString()} of{" "}
                {codeLines.length.toLocaleString()} lines
              </span>
              <button
                type="button"
                className="button secondary small"
                onClick={() => setShowAll(true)}
              >
                Show all lines
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
