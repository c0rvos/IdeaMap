import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Code2,
  Download,
  ExternalLink,
  FileCode,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Minus,
  Music,
  Play,
  Plus,
} from "lucide-react";
import { useBlobUrl, kindOf } from "../blobs";
import { formatBytes, type Idea, type MediaKind, type MediaRef } from "../model";
import { AudioPlayer } from "./AudioPlayer";
import { DocumentViewer } from "./DocumentViewer";
import { detectDocType, isDocReadable } from "../docReader";
import { IconButton, Modal } from "./ui";

export function kindIcon(kind: MediaKind, name = "", type = "") {
  if (kind === "video") return Film;
  if (kind === "audio") return Music;
  if (kind === "image") return ImageIcon;
  const docType = detectDocType(name, type);
  if (docType === "code") return FileCode;
  if (docType === "csv" || docType === "tsv") return FileSpreadsheet;
  if (docType === "json" || docType === "xml" || docType === "html") return Code2;
  return FileText;
}

/** Short file type label such as "PDF", "RUST", "PY", "JSON", "CSV". */
export function fileLabel(name: string, type: string) {
  const ext = (name.includes(".") ? name.split(".").pop() : type.split("/")[1]) || "";
  const cleaned = ext.replace(/^x-/, "").slice(0, 5).toUpperCase();
  if (cleaned === "RS") return "RUST";
  if (cleaned === "MD") return "MD";
  if (cleaned === "TSX" || cleaned === "JSX") return cleaned;
  return cleaned || "FILE";
}

const DECODE_LIMIT = 25 * 1024 * 1024;

/** A file placed on the canvas. Drag it to move, double-click to open. */
export function MediaNode({ data, selected }: NodeProps<Idea>) {
  const m = data.media;
  const url = useBlobUrl(m?.key);
  if (!m) return null;
  const Icon = kindIcon(m.kind, m.name, m.type);
  const audio = m.kind === "audio";
  const docType = detectDocType(m.name, m.type);
  const isReadable = isDocReadable(m.name, m.type);

  return (
    <div
      className={`media-node media-${m.kind} ${selected ? "is-selected" : ""} ${data.dimmed ? "is-dimmed" : ""}`}
      style={audio ? { width: 300 } : { width: m.w, height: m.h }}
    >
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        aria-label="Connect to this item"
      />
      {m.kind === "image" && url && (
        <img className="media-img" src={url} alt={m.name} draggable={false} />
      )}
      {m.kind === "video" && url && (
        <div className="media-video">
          <video src={url} muted preload="metadata" playsInline />
          <span className="play-badge">
            <Play size={15} fill="currentColor" />
          </span>
        </div>
      )}
      {(m.kind === "image" || m.kind === "video") && !url && (
        <div className="media-missing">
          <Icon size={22} />
          <span>{m.name}</span>
        </div>
      )}
      {audio && (
        <AudioPlayer
          src={url}
          name={m.name}
          meta={`${fileLabel(m.name, m.type)} · ${formatBytes(m.size)}`}
          seed={m.key}
          decode={m.size <= DECODE_LIMIT}
        />
      )}
      {m.kind === "doc" && (
        <div className={`doc-card doc-kind-${docType}`}>
          <span className={`doc-badge badge-${docType}`}>
            {fileLabel(m.name, m.type)}
          </span>
          <div>
            <strong title={m.name}>{m.name}</strong>
            <small>
              {formatBytes(m.size)} · {isReadable ? "double-click to read" : "double-click to open"}
            </small>
          </div>
        </div>
      )}
      {(m.kind === "image" || m.kind === "video") && (
        <div className="media-caption">
          <Icon size={11} />
          <span>{m.name}</span>
        </div>
      )}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        aria-label="Connect from this item"
      />
    </div>
  );
}

/** Small preview used in the inspector's attachment list. */
export function MediaThumb({ item }: { item: MediaRef }) {
  const url = useBlobUrl(item.key, item.url);
  const kind = kindOf(item);
  if (kind === "image" && url) return <img src={url} alt="" />;
  const Icon = kindIcon(kind, item.name, item.type);
  return (
    <span className="thumb-icon">
      <Icon size={18} />
    </span>
  );
}

const ZOOM_STEPS = [1, 1.25, 1.5, 2, 3, 4, 6];

/** Full-size viewer for any stored file: fit-to-window images, readable documents. */
export function MediaViewer({
  item,
  onClose,
}: {
  item: MediaRef;
  onClose: () => void;
}) {
  const url = useBlobUrl(item.key, item.url);
  const [step, setStep] = useState(0);
  const [panning, setPanning] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(
    null,
  );
  const kind = kindOf(item);
  const isDoc = kind === "doc";
  const isPdf = isDoc && detectDocType(item.name, item.type) === "pdf";
  const zoom = ZOOM_STEPS[step];
  const zoomBy = (dir: 1 | -1) =>
    setStep((s) => Math.max(0, Math.min(ZOOM_STEPS.length - 1, s + dir)));

  // Keyboard zoom for images: + / - / 0.
  useEffect(() => {
    if (kind !== "image") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === "+" || e.key === "=") zoomBy(1);
      else if (e.key === "-" || e.key === "_") zoomBy(-1);
      else if (e.key === "0") setStep(0);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [kind]);

  // Keep the zoomed image centred instead of jumping to its top-left corner.
  useEffect(() => {
    const el = stage.current;
    if (!el || step === 0) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [step]);

  const startPan = (e: PointerEvent<HTMLDivElement>) => {
    const el = stage.current;
    if (!el || step === 0 || e.button !== 0) return;
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
    el.setPointerCapture(e.pointerId);
    setPanning(true);
  };
  const movePan = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = stage.current;
    if (!d || !el) return;
    el.scrollLeft = d.left - (e.clientX - d.x);
    el.scrollTop = d.top - (e.clientY - d.y);
  };
  const endPan = () => {
    drag.current = null;
    setPanning(false);
  };

  return (
    <Modal
      title={item.name}
      subtitle={`${fileLabel(item.name, item.type)} · ${formatBytes(item.size)}`}
      onClose={onClose}
      className={`image-viewer-modal ${isDoc ? "doc-viewer-modal" : ""}`}
    >
      <div
        ref={stage}
        className={`image-viewer kind-${kind}${isDoc ? " is-doc" : ""}${
          kind === "audio" ? " is-audio" : ""
        }${step > 0 ? " is-zoomed" : ""}${panning ? " is-panning" : ""}`}
        onPointerDown={startPan}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        {!url && kind !== "audio" && (
          <p className="muted-text viewer-empty">Loading your file…</p>
        )}
        {url && kind === "image" && (
          <img
            src={url}
            alt={item.name}
            draggable={false}
            style={step > 0 ? { width: `${zoom * 100}%` } : undefined}
            onDoubleClick={() => setStep((s) => (s === 0 ? 3 : 0))}
          />
        )}
        {url && kind === "video" && (
          <video
            className="media-player"
            src={url}
            controls
            autoPlay
            playsInline
          />
        )}
        {kind === "audio" && (
          <AudioPlayer
            src={url}
            seed={item.key ?? item.name}
            variant="large"
            autoPlay
            decode={item.size <= DECODE_LIMIT}
          />
        )}
        {isDoc && (
          <DocumentViewer
            name={item.name}
            type={item.type}
            url={url}
            blobKey={item.key}
          />
        )}
      </div>
      <div className="image-viewer-controls">
        {kind === "image" && (
          <>
            <div className="zoom-group" role="group" aria-label="Zoom">
              <IconButton
                label="Zoom image out"
                disabled={step === 0}
                onClick={() => zoomBy(-1)}
              >
                <Minus size={16} />
              </IconButton>
              <button
                type="button"
                className="zoom-readout"
                aria-label="Fit image to window (0)"
                onClick={() => setStep(0)}
              >
                {step === 0 ? "Fit" : `${Math.round(zoom * 100)}%`}
              </button>
              <IconButton
                label="Zoom image in"
                disabled={step === ZOOM_STEPS.length - 1}
                onClick={() => zoomBy(1)}
              >
                <Plus size={16} />
              </IconButton>
            </div>
            <span className="viewer-hint">Double-click to zoom, drag to pan</span>
          </>
        )}
        <div className="viewer-actions">
          {url && (kind === "image" || kind === "video" || isPdf) && (
            <a
              className="button secondary small"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} />
              Open in new tab
            </a>
          )}
          {url && (
            <a
              className="button secondary small"
              href={url}
              download={item.name}
            >
              <Download size={14} />
              Download
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}
