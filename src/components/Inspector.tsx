import { useEffect, useRef, useState } from "react";
import { MediaThumb } from "./MediaNode";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Layers2,
  Link2,
  Palette,
  Paperclip,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  COLORS,
  formatBytes,
  type Attachment,
  type ColorName,
  type Idea,
  type IdeaData,
  type Relation,
  type StyleName,
} from "../model";
import { IconButton } from "./ui";
import { ShapePicker } from "./ShapePicker";

type Props = {
  node: Idea;
  nodes: Idea[];
  edges: Relation[];
  onChange: (data: Partial<IdeaData>) => void;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDrill: () => void;
  onEdge: (id: string) => void;
  onAttach: (files: FileList | null) => void;
  onViewAttachment: (attachment: Attachment) => void;
};

export function NodeInspector({
  node,
  nodes,
  edges,
  onChange,
  onClose,
  onDuplicate,
  onDelete,
  onDrill,
  onEdge,
  onAttach,
  onViewAttachment,
}: Props) {
  const [tab, setTab] = useState<"details" | "connections">("details");
  const [tagValue, setTagValue] = useState("");
  const [addingTag, setAddingTag] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const tagRef = useRef<HTMLInputElement>(null);
  const connections = edges.filter(
    (e) => e.source === node.id || e.target === node.id,
  );
  useEffect(() => {
    setTagValue("");
    setAddingTag(false);
  }, [node.id]);
  const addTag = () => {
    const value = tagValue.trim().replace(/^#/, "");
    if (value && !node.data.tags.includes(value))
      onChange({ tags: [...node.data.tags, value] });
    setTagValue("");
    setAddingTag(false);
  };
  return (
    <>
      <div className="inspector-heading">
        <SlidersHorizontal size={16} />
        <h2>Idea details</h2>
        <IconButton label="Close details" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </div>
      <div className="inspector-tabs">
        <button
          className={tab === "details" ? "active" : ""}
          onClick={() => setTab("details")}
        >
          Properties
        </button>
        <button
          className={tab === "connections" ? "active" : ""}
          onClick={() => setTab("connections")}
        >
          Connections <span>{connections.length}</span>
        </button>
      </div>
      <div className="inspector-content" key={node.id}>
        {tab === "details" ? (
          <>
            <div className="field-group">
              <label htmlFor="idea-title">Title</label>
              <input
                id="idea-title"
                className="field title-field"
                value={node.data.label}
                placeholder="Give your idea a name"
                onChange={(e) => onChange({ label: e.target.value })}
              />
            </div>
            <div className="field-group">
              <label htmlFor="idea-notes">
                Notes{" "}
                <span className="optional-label">A little more context</span>
              </label>
              <textarea
                id="idea-notes"
                className="field notes-field"
                value={node.data.notes}
                onChange={(e) => onChange({ notes: e.target.value })}
                placeholder="What is on your mind?"
              />
            </div>
            <div className="field-group tags-field">
              <div className="field-label">
                <label htmlFor="tag-input">Tags</label>
                <button
                  aria-label="Add tag"
                  className="text-icon"
                  onClick={() => {
                    setAddingTag(true);
                    setTimeout(() => tagRef.current?.focus(), 30);
                  }}
                >
                  <Plus size={14} />
                </button>
              </div>
              <div className="tag-list">
                {node.data.tags.map((tag) => (
                  <span className="tag" key={tag}>
                    <span className="tag-hash">#</span>
                    {tag}
                    <button
                      aria-label={`Remove ${tag} tag`}
                      onClick={() =>
                        onChange({
                          tags: node.data.tags.filter((t) => t !== tag),
                        })
                      }
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                {addingTag && (
                  <input
                    autoFocus
                    ref={tagRef}
                    id="tag-input"
                    className="tag-input"
                    value={tagValue}
                    onChange={(e) => setTagValue(e.target.value)}
                    placeholder="New tag"
                    onBlur={addTag}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTag();
                      }
                      if (e.key === "Escape") {
                        setAddingTag(false);
                        setTagValue("");
                      }
                    }}
                  />
                )}
                {!node.data.tags.length && !addingTag && (
                  <button
                    className="empty-tag"
                    onClick={() => setAddingTag(true)}
                  >
                    Add a tag to keep things organized
                  </button>
                )}
              </div>
            </div>
            <div className="inspector-divider" />
            <button
              className="section-toggle"
              onClick={() => setAppearanceOpen(!appearanceOpen)}
              aria-expanded={appearanceOpen}
            >
              <Palette size={14} />
              <span>APPEARANCE</span>
              <ChevronDown
                size={14}
                className={!appearanceOpen ? "rotated" : ""}
              />
            </button>
            {appearanceOpen && (
              <div className="appearance-controls">
                <div className="field-group">
                  <label>Color</label>
                  <div className="color-picker">
                    {(Object.keys(COLORS) as ColorName[]).map((color) => (
                      <button
                        key={color}
                        className={`color-swatch ${node.data.color === color ? "selected" : ""}`}
                        style={{ background: COLORS[color].dot }}
                        aria-label={COLORS[color].label}
                        aria-pressed={node.data.color === color}
                        data-tooltip={COLORS[color].label}
                        onClick={() => onChange({ color })}
                      >
                        {node.data.color === color && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field-group">
                  <label>Shape</label>
                  <ShapePicker value={node.data.shape} onSelect={(shape) => onChange({ shape })} />
                </div>
                <div className="style-row">
                  <label htmlFor="node-icon">Illustration</label>
                  <div className="select-wrap">
                    <select id="node-icon" value={node.data.compact ? "compact" : node.data.icon}
                      onChange={(e) => onChange(e.target.value === "compact"
                        ? { compact: true } : { compact: false, icon: e.target.value })}>
                      {Object.entries({
                        compact: "Compact", none: "None", bulb: "Light bulb", chat: "Conversation",
                        puzzle: "Puzzle", plane: "Paper plane", aim: "Bullseye", sparkles: "Sparkles",
                        users: "People", lightbulb: "Idea", target: "Target", message: "Message",
                        scan: "Scan", pin: "Pin", book: "Book", eye: "Eye", file: "File",
                      }).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    <ChevronDown size={14} />
                  </div>
                </div>
                <div className="style-row">
                  <label htmlFor="node-style">Style</label>
                  <div className="select-wrap">
                    <select
                      id="node-style"
                      value={node.data.appearance}
                      onChange={(e) =>
                        onChange({ appearance: e.target.value as StyleName })
                      }
                    >
                      <option value="soft">Soft fill</option>
                      <option value="minimal">Minimal</option>
                      <option value="outline">Outline</option>
                      <option value="glass">Glass</option>
                      <option value="neon">Neon</option>
                      <option value="sticky">Sticky note</option>
                    </select>
                    <ChevronDown size={13} />
                  </div>
                </div>
              </div>
            )}
            <div className="inspector-divider" />
            <div className="inside-section">
              <div className="field-label">
                <label>
                  <Layers2 size={14} />
                  Inside this idea
                </label>
                <span className="inside-count">
                  {node.data.children?.nodes.length || 0}
                </span>
              </div>
              <p>There is always room to go a little deeper.</p>
              <button className="open-inside-button" onClick={onDrill}>
                <Layers2 size={14} />
                <span>Open nested map</span>
                <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="inspector-divider" />
            <div
              className="attachments-section"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onAttach(e.dataTransfer.files);
              }}
            >
              <div className="field-label">
                <label>
                  <Paperclip size={14} />
                  Attachments
                </label>
                <IconButton
                  label="Attach a file"
                  onClick={() => fileRef.current?.click()}
                >
                  <Plus size={14} />
                </IconButton>
              </div>
              {node.data.attachments.map((attachment) => (
                <div className="attachment-row" key={attachment.id}>
                  <button
                    className="attachment-open"
                    onClick={() => onViewAttachment(attachment)}
                  >
                    <MediaThumb item={attachment} />
                    <span>
                      <strong>{attachment.name}</strong>
                      <small>{formatBytes(attachment.size)}</small>
                    </span>
                  </button>
                  <IconButton
                    label={`Remove ${attachment.name}`}
                    onClick={() =>
                      onChange({
                        attachments: node.data.attachments.filter(
                          (a) => a.id !== attachment.id,
                        ),
                      })
                    }
                  >
                    <X size={13} />
                  </IconButton>
                </div>
              ))}
              <button
                className="attachment-add"
                onClick={() => fileRef.current?.click()}
              >
                <Plus size={13} />
                {node.data.attachments.length
                  ? "Add another file"
                  : "Drop a file here, or browse"}
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  onAttach(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </>
        ) : (
          <div className="connections-panel">
            <div className="connection-intro">
              <Link2 size={20} />
              <h3>Ideas are better connected.</h3>
              <p>
                Drag from a dot on this idea to another to make a connection.
              </p>
            </div>
            {connections.map((edge) => {
              const outgoing = edge.source === node.id;
              const other = nodes.find(
                (n) => n.id === (outgoing ? edge.target : edge.source),
              );
              return (
                <button
                  key={edge.id}
                  className="connection-item"
                  onClick={() => onEdge(edge.id)}
                >
                  {outgoing ? (
                    <ArrowUpRight size={16} />
                  ) : (
                    <ArrowDownLeft size={16} />
                  )}
                  <span>
                    <strong>{other?.data.label}</strong>
                    <small>
                      {String(edge.label || edge.data?.kind || "related to")}
                    </small>
                  </span>
                  <ArrowRight size={14} />
                </button>
              );
            })}
            {!connections.length && (
              <p className="empty-connections">
                No connections yet. Your next connection is one drag away.
              </p>
            )}
          </div>
        )}
      </div>
      <div className="inspector-footer">
        <button onClick={onDuplicate}>
          <Copy size={14} />
          Duplicate
        </button>
        <span />
        <button className="delete-action" onClick={onDelete}>
          <Trash2 size={14} />
          Delete
        </button>
      </div>
    </>
  );
}

export function EdgeInspector({
  edge,
  nodes,
  onChange,
  onClose,
  onReverse,
  onDelete,
}: {
  edge: Relation;
  nodes: Idea[];
  onChange: (updates: Partial<Relation>) => void;
  onClose: () => void;
  onReverse: () => void;
  onDelete: () => void;
}) {
  const source = nodes.find((n) => n.id === edge.source);
  const target = nodes.find((n) => n.id === edge.target);
  const kinds = [
    "related to",
    "supports",
    "depends on",
    "contradicts",
    "references",
    "caused by",
  ];
  return (
    <>
      <div className="inspector-heading">
        <Link2 size={16} />
        <h2>Connection details</h2>
        <IconButton label="Close details" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </div>
      <div className="inspector-content edge-inspector">
        <div className="edge-endpoints">
          <span
            style={{ background: COLORS[source?.data.color || "neutral"].fill }}
          >
            {source?.data.label}
          </span>
          <ArrowDownLeft size={19} />
          <span
            style={{ background: COLORS[target?.data.color || "neutral"].fill }}
          >
            {target?.data.label}
          </span>
        </div>
        <div className="field-group">
          <label htmlFor="relation-type">Relationship</label>
          <select
            id="relation-type"
            className="field"
            value={edge.data?.kind || "related to"}
            onChange={(e) =>
              onChange({
                label: e.target.value,
                data: { ...edge.data!, kind: e.target.value },
              })
            }
          >
            {kinds.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="edge-label">Label</label>
          <input
            id="edge-label"
            className="field"
            value={String(edge.label || "")}
            onChange={(e) => onChange({ label: e.target.value })}
            placeholder="Describe the connection"
          />
        </div>
        <div className="field-group">
          <label htmlFor="edge-line">Line style</label>
          <select
            className="field"
            id="edge-line"
            value={edge.data?.lineStyle || "solid"}
            onChange={(e) =>
              onChange({
                data: { ...edge.data!, lineStyle: e.target.value },
                style: {
                  ...edge.style,
                  strokeDasharray:
                    e.target.value === "dashed"
                      ? "6 5"
                      : e.target.value === "dotted"
                        ? "2 5"
                        : e.target.value === "dash-dot"
                          ? "9 4 2 4"
                          : undefined,
                },
              })
            }
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
            <option value="dash-dot">Dash-dot</option>
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="edge-thickness">
            Thickness{" "}
            <span className="optional-label">
              {Number(edge.style?.strokeWidth || 1.5)} px
            </span>
          </label>
          <input
            id="edge-thickness"
            type="range"
            min="1"
            max="8"
            step="0.5"
            value={Number(edge.style?.strokeWidth || 1.5)}
            onChange={(e) =>
              onChange({
                style: { ...edge.style, strokeWidth: Number(e.target.value) },
              })
            }
          />
        </div>
        <div className="field-group">
          <label htmlFor="edge-direction">Direction</label>
          <select
            className="field"
            id="edge-direction"
            value={edge.data?.direction || "none"}
            onChange={(e) =>
              onChange({ data: { ...edge.data!, direction: e.target.value } })
            }
          >
            <option value="none">No arrow</option>
            <option value="forward">To target</option>
            <option value="backward">To source</option>
            <option value="both">Both directions</option>
          </select>
        </div>
        <div className="style-row">
          <label htmlFor="edge-color">Line color</label>
          <input
            id="edge-color"
            type="color"
            value={String(edge.style?.stroke || "#bcbfb4")}
            onChange={(e) =>
              onChange({ style: { ...edge.style, stroke: e.target.value } })
            }
          />
        </div>
        <button
          className="open-inside-button reverse-button"
          onClick={onReverse}
        >
          <ArrowRight size={15} />
          <span>Reverse connection</span>
        </button>
      </div>
      <div className="inspector-footer">
        <button className="delete-action" onClick={onDelete}>
          <Trash2 size={14} />
          Delete connection
        </button>
      </div>
    </>
  );
}
