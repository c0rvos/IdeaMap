import { useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Code2,
  FileText,
  FolderOpen,
  Grid2X2,
  HardDrive,
  Layers2,
  LockKeyhole,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  X,
} from "lucide-react";
import {
  COLORS,
  cleanGraph,
  THEMES,
  relativeTime,
  templateGraph,
  type Graph,
  type Project,
  type Settings,
} from "../model";
import { IconButton, Modal, Toggle } from "./ui";

export function MapPreview({ graph }: { graph: Graph }) {
  const minX = Math.min(...graph.nodes.map((n) => n.position.x), 0) - 30;
  const minY = Math.min(...graph.nodes.map((n) => n.position.y), 0) - 30;
  const width =
    Math.max(...graph.nodes.map((n) => n.position.x + 240), 500) - minX + 30;
  const height =
    Math.max(...graph.nodes.map((n) => n.position.y + 150), 350) - minY + 30;
  return (
    <svg
      className="map-preview"
      viewBox={`${minX} ${minY} ${width} ${height}`}
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="preview-dots"
          x="0"
          y="0"
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="#d9ddd1" />
        </pattern>
      </defs>
      <rect
        x={minX}
        y={minY}
        width={width}
        height={height}
        fill="url(#preview-dots)"
      />
      {graph.edges.map((edge) => {
        const a = graph.nodes.find((n) => n.id === edge.source);
        const b = graph.nodes.find((n) => n.id === edge.target);
        if (!a || !b) return null;
        const side = edge.sourceHandle === "left" ? -1 : 1;
        const x1 = a.position.x + (side > 0 ? 205 : 0);
        const y1 = a.position.y + 55;
        const x2 = b.position.x + (side > 0 ? 0 : 205);
        const y2 = b.position.y + 55;
        return (
          <path
            key={edge.id}
            d={`M${x1},${y1} C${x1 + side * 45},${y1} ${x2 - side * 45},${y2} ${x2},${y2}`}
            fill="none"
            stroke={String(edge.style?.stroke || "#b8c2ae")}
            strokeWidth="3"
          />
        );
      })}
      {graph.nodes.map((node) => (
        <g key={node.id}>
          <rect
            x={node.position.x}
            y={node.position.y}
            width="205"
            height="110"
            rx="12"
            fill={
              node.data.kind === "root"
                ? "#9baeff"
                : COLORS[node.data.color].fill
            }
            stroke={COLORS[node.data.color].border}
            strokeWidth="2"
          />
          <rect
            x={node.position.x + 18}
            y={node.position.y + 20}
            width="19"
            height="19"
            rx="5"
            fill={COLORS[node.data.color].dot}
          />
          <rect
            x={node.position.x + 18}
            y={node.position.y + 54}
            width={Math.min(node.data.label.length * 5, 157)}
            height="8"
            rx="4"
            fill="#50584b"
            opacity="0.6"
          />
          <rect
            x={node.position.x + 18}
            y={node.position.y + 76}
            width="115"
            height="5"
            rx="2"
            fill="#50584b"
            opacity="0.18"
          />
        </g>
      ))}
    </svg>
  );
}

const templates = [
  {
    id: "blank",
    name: "A blank canvas",
    description: "A little space for a big idea.",
    label: "MAKE IT YOURS",
  },
  {
    id: "discovery",
    name: "Product discovery",
    description: "From a good question to a better product.",
    label: "A FRESH PERSPECTIVE",
  },
  {
    id: "research",
    name: "Research & insights",
    description: "Listen, learn, and connect the dots.",
    label: "STAY CURIOUS",
  },
  {
    id: "reading",
    name: "Reading notes",
    description: "Give the ideas you love a place to live.",
    label: "KEEP THE GOOD STUFF",
  },
  { id: "decision", name: "Decision tree", description: "Compare outcomes before making a call.", label: "FLOWCHART" },
  { id: "swot", name: "SWOT analysis", description: "Map strengths, weaknesses, opportunities and threats.", label: "STRATEGY" },
  { id: "retro", name: "Retrospective", description: "Decide what to start, stop and keep doing.", label: "TEAMWORK" },
  { id: "opportunity", name: "Opportunity map", description: "Connect user needs with possible outcomes.", label: "IDEATION" },
];

export function NewMapDialog({
  onClose,
  onCreate,
  rename,
  onRename,
}: {
  onClose: () => void;
  onCreate: (name: string, template: string, description: string) => void;
  rename?: Project;
  onRename?: (name: string, description: string) => void;
}) {
  const [name, setName] = useState(rename?.name || "");
  const [description, setDescription] = useState(rename?.description || "");
  const [template, setTemplate] = useState("blank");
  return (
    <Modal
      title={rename ? "Edit map" : "New map"}
      onClose={onClose}
    >
      <form
        className="new-map-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (rename) onRename?.(name.trim(), description.trim());
          else onCreate(name.trim(), template, description.trim());
        }}
      >
        <div className="field-group">
          <label htmlFor="map-name">Map name</label>
          <input
            id="map-name"
            autoFocus
            className="field"
            placeholder="What is on your mind?"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="field-group">
          <label htmlFor="map-description">
            Description <span className="optional-label">Optional</span>
          </label>
          <input
            id="map-description"
            className="field"
            placeholder="What are you exploring?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={180}
          />
        </div>
        {!rename && (
          <div className="field-group">
            <label>Start with</label>
            <div className="starter-options">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={template === t.id ? "selected" : ""}
                  aria-pressed={template === t.id}
                  title={t.description}
                  onClick={() => setTemplate(t.id)}
                >
                  {t.id === "blank" ? <Plus size={19} /> : <MapPreview graph={previews[t.id]} />}
                  <span>
                    {t.id === "blank"
                      ? "Blank canvas"
                      : t.id === "discovery"
                        ? "Discovery"
                        : t.id === "research" ? "Research" : t.name}
                  </span>
                  {template === t.id && (
                    <Check size={12} className="starter-check" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="button primary"
            disabled={!name.trim()}
          >
            {rename ? "Save changes" : "Create map"}
            <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

const previews = Object.fromEntries(templates.map(({ id }) => [id, templateGraph(id)]));

export function TemplatesDialog({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (name: string, template: string) => void;
}) {
  return (
    <Modal
      title="Templates"
      subtitle="Choose a starting point for a new map."
      onClose={onClose}
      className="wide-modal templates-modal"
    >
      <div className="template-grid">
        {templates.map((template) => (
          <button
            className="template-option"
            key={template.id}
            onClick={() =>
              onSelect(
                template.id === "blank" ? "Untitled map" : template.name,
                template.id,
              )
            }
          >
            <MapPreview graph={previews[template.id]} />
            <div className="template-info">
              <span>{template.label}</span>
              <h3>
                {template.name}
                <ArrowUpRight size={17} />
              </h3>
              <p>{template.description}</p>
            </div>
          </button>
        ))}
      </div>
      <div className="modal-footnote">
        <Sparkles size={14} />
        Good ideas do not need a perfect starting point.
      </div>
    </Modal>
  );
}

export function LibraryDialog({
  projects,
  initialFilter,
  onClose,
  onOpen,
  onNew,
  onFavorite,
}: {
  projects: Project[];
  initialFilter: string;
  onClose: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onFavorite: (id: string) => void;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [query, setQuery] = useState("");
  const list = projects
    .filter((p) => filter !== "favorites" || p.favorite)
    .filter((p) =>
      `${p.name} ${p.description}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => (filter === "recent" ? b.updatedAt - a.updatedAt : 0));
  return (
    <Modal
      title="Room for all your ideas."
      subtitle="Your maps, your thoughts, your next big thing."
      onClose={onClose}
      className="wide-modal library-modal"
    >
      <div className="library-toolbar">
        <div className="library-tabs">
          {[
            { id: "all", title: "All maps", Icon: Grid2X2 },
            { id: "favorites", title: "Favorites", Icon: Star },
            { id: "recent", title: "Recent", Icon: Clock3 },
          ].map(({ id, title, Icon }) => (
            <button
              key={id}
              className={filter === id ? "active" : ""}
              onClick={() => setFilter(id)}
            >
              <Icon size={14} />
              {title}
            </button>
          ))}
        </div>
        <button className="button primary small" onClick={onNew}>
          <Plus size={14} />
          New map
        </button>
      </div>
      <div className="library-search">
        <Search size={16} />
        <input
          aria-label="Search maps"
          placeholder="Find a map..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button aria-label="Clear search" onClick={() => setQuery("")}>
            <X size={14} />
          </button>
        )}
      </div>
      <div className="project-grid">
        {list.map((project) => (
          <div className="library-project" key={project.id}>
            <button
              className="project-preview-button"
              onClick={() => onOpen(project.id)}
              aria-label={`Open ${project.name}`}
            >
              <MapPreview graph={project.graph} />
            </button>
            <div className="library-project-info">
              <button
                className="library-project-name"
                onClick={() => onOpen(project.id)}
              >
                <h3>{project.name}</h3>
                <span>
                  {project.graph.nodes.length} ideas <i />
                  Edited {relativeTime(project.updatedAt).toLowerCase()}
                </span>
              </button>
              <IconButton
                label={
                  project.favorite
                    ? "Remove from favorites"
                    : "Add to favorites"
                }
                onClick={() => onFavorite(project.id)}
              >
                <Star
                  size={16}
                  fill={project.favorite ? "#d2b86f" : "none"}
                  color={project.favorite ? "#b59a53" : "currentColor"}
                />
              </IconButton>
            </div>
          </div>
        ))}
      </div>
      {!list.length && (
        <div className="library-empty">
          <FolderOpen size={34} strokeWidth={1.4} />
          <h3>{query ? "No maps found." : "Keep your favorites close."}</h3>
          <p>
            {query
              ? "Try a different name or a shorter search."
              : "Star a map and it will find a home right here."}
          </p>
        </div>
      )}
    </Modal>
  );
}

export type Backup = {
  id: string;
  name: string;
  createdAt: number;
  project: Project;
};
export function SettingsDialog({
  settings,
  onChange,
  onClose,
  backups,
  onBackup,
  onRestore,
  onExportWorkspace,
  storageDir,
  onChooseStorageDir,
}: {
  settings: Settings;
  onChange: (settings: Partial<Settings>) => void;
  onClose: () => void;
  backups: Backup[];
  onBackup: () => void;
  onRestore: (backup: Backup) => void;
  onExportWorkspace: () => void;
  storageDir?: string | null;
  onChooseStorageDir?: () => void;
}) {
  const [tab, setTab] = useState("appearance");
  return (
    <Modal
      title="A workspace that feels like you."
      subtitle="A few small details. A better place to think."
      onClose={onClose}
      className="settings-modal"
    >
      <div className="settings-tabs">
        {["appearance", "canvas", "storage"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {tab === "appearance" && (
        <div className="settings-content">
          <h3>Set the mood.</h3>
          <p>Choose a little light, a little dark, or something in between.</p>
          <div className="theme-options">
            {["Light", "Dark", "Paper"].map((t) => (
              <button
                key={t}
                className={`theme-option preview-${t.toLowerCase()} ${settings.theme === t ? "selected" : ""}`}
                onClick={() => onChange({ theme: t })}
              >
                <span className="theme-preview">
                  <span />
                  <span />
                  <span />
                </span>
                <span>
                  {t === "Dark" ? <Moon size={14} /> : <Sun size={14} />}
                  {t}
                  {settings.theme === t && <Check size={13} />}
                </span>
              </button>
            ))}
          </div>
          <div className="settings-row">
            <div>
              <strong>More color, more character</strong>
              <p>Explore all ten workspace themes.</p>
            </div>
            <select
              aria-label="Workspace theme"
              className="field"
              value={settings.theme}
              onChange={(e) => onChange({ theme: e.target.value })}
            >
              {THEMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      )}
      {tab === "canvas" && (
        <div className="settings-content">
          <h3>Make room to explore.</h3>
          <p>Fine-tune the canvas to the way you think.</p>
          <div className="settings-row">
            <div>
              <strong>Dot grid</strong>
              <p>A little structure for your free-flowing thoughts.</p>
            </div>
            <Toggle
              label="Show dot grid"
              value={settings.grid}
              onChange={(grid) => onChange({ grid })}
            />
          </div>
          <div className="settings-row">
            <div>
              <strong>Map overview</strong>
              <p>Keep the bigger picture in view.</p>
            </div>
            <Toggle
              label="Show map overview"
              value={settings.minimap}
              onChange={(minimap) => onChange({ minimap })}
            />
          </div>
          <div className="settings-row">
            <div>
              <strong>Snap to grid</strong>
              <p>A tidy home for every idea.</p>
            </div>
            <Toggle
              label="Snap nodes to grid"
              value={settings.snap}
              onChange={(snap) => onChange({ snap })}
            />
          </div>
        </div>
      )}
      {tab === "storage" && (
        <div className="settings-content">
          <div className="storage-heading">
            <ShieldCheck size={30} />
            <div>
              <h3>Your ideas belong to you.</h3>
              <p>
                {storageDir
                  ? "Saved on this computer. No account, no server."
                  : "Saved in this browser. No account, no server."}
              </p>
            </div>
          </div>
          {storageDir ? (
            <div className="settings-row">
              <div className="storage-dir-info">
                <strong>Where your maps live</strong>
                <p className="storage-dir-path" title={storageDir}>
                  {storageDir}
                </p>
              </div>
              {onChooseStorageDir && (
                <button
                  className="button secondary"
                  onClick={onChooseStorageDir}
                >
                  <FolderOpen size={15} />
                  Choose folder
                </button>
              )}
            </div>
          ) : (
            <p className="storage-warning">
              Clearing browser data will remove your workspace. Export a copy to
              keep your ideas safe.
            </p>
          )}
          <div className="settings-row">
            <div>
              <strong>Autosave delay</strong>
              <p>How soon your changes are saved.</p>
            </div>
            <select
              className="field"
              aria-label="Autosave delay"
              value={settings.autosave}
              onChange={(e) => onChange({ autosave: Number(e.target.value) })}
            >
              <option value={400}>400 ms</option>
              <option value={700}>700 ms</option>
              <option value={1000}>1 second</option>
            </select>
          </div>
          <div className="storage-actions">
            <button className="button secondary" onClick={onBackup}>
              <HardDrive size={15} />
              Back up this map
            </button>
            <button className="button secondary" onClick={onExportWorkspace}>
              <ArrowDownToLine size={15} />
              Export workspace
            </button>
          </div>
          <h4 className="backups-heading">
            Recent local backups <span>{backups.length}</span>
          </h4>
          {backups.length ? (
            backups.slice(0, 5).map((backup) => (
              <div className="backup-item" key={backup.id}>
                <Clock3 size={16} />
                <span>
                  <strong>{backup.name}</strong>
                  <small>{new Date(backup.createdAt).toLocaleString()}</small>
                </span>
                <button onClick={() => onRestore(backup)}>
                  Restore
                  <ChevronRight size={12} />
                </button>
              </div>
            ))
          ) : (
            <p className="muted-text">
              No backups yet. Create your first one above.
            </p>
          )}
        </div>
      )}
      <div className="modal-footnote">
        <LockKeyhole size={13} />
        Local-first. Private by default. Always yours.
      </div>
    </Modal>
  );
}

export function ShareDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const [status, setStatus] = useState("Copy link");
  const link = useMemo(() => {
    // Local blob keys cannot be opened by a different browser. Offer file export instead.
    const hasFiles = (graph: Graph): boolean => graph.nodes.some(({ data }) =>
      !!data.media || !!data.attachments.length || (!!data.children && hasFiles(data.children)));
    if (hasFiles(project.graph)) return "";
    const snapshot = JSON.stringify({ ...project, graph: cleanGraph(project.graph) },
      (key, value) => key === "viewport" ? undefined : value);
    if (snapshot.length > 45000) return "";
    const bytes = new TextEncoder().encode(snapshot);
    if (bytes.length > 45000) return "";
    const hash = encodeURIComponent(btoa(String.fromCharCode(...bytes)));
    return `${location.origin}${location.pathname}#map=${hash}`;
  }, [project]);
  return (
    <Modal title="Share a snapshot" onClose={onClose}
      subtitle={link ? "Anyone with this link can read the entire map, including notes and nested maps. Later edits stay private."
        : "For large maps or maps with local files, use Export to send a complete copy."}>
      {link && <div className="new-map-form">
        <input className="field" readOnly aria-label="Shareable snapshot link" value={link} onFocus={(e) => e.target.select()} />
        <div className="modal-actions">
          <button className="button primary" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setStatus("Copied!"); }
            catch { setStatus("Copy manually from the field above"); }
          }}>{status}</button>
        </div>
      </div>}
    </Modal>
  );
}

export function ExportDialog({
  project,
  onClose,
  onExport,
}: {
  project: Project;
  onClose: () => void;
  onExport: (format: string) => void;
}) {
  const [format, setFormat] = useState("json");
  return (
    <Modal
      title="Good ideas travel."
      subtitle={`Take a copy of "${project.name}" with you.`}
      onClose={onClose}
    >
      <div className="export-options">
        {[
          {
            id: "json",
            name: "IdeaMap document",
            ext: ".json",
            text: "Everything included: ideas, connections, nested maps, and files.",
            Icon: Code2,
          },
          {
            id: "md",
            name: "Markdown",
            ext: ".md",
            text: "An easy-to-read outline for your notes, docs, or next big presentation.",
            Icon: FileText,
          },
        ].map(({ id, name, ext, text, Icon }) => (
          <button
            key={id}
            className={format === id ? "selected" : ""}
            onClick={() => setFormat(id)}
          >
            <span className="export-icon">
              <Icon size={23} />
            </span>
            <span>
              <strong>
                {name}
                <small>{ext}</small>
              </strong>
              <p>{text}</p>
            </span>
            <span className="radio-dot">{format === id && <span />}</span>
          </button>
        ))}
      </div>
      <div className="export-note">
        <Layers2 size={15} />
        Includes every nested map, not just the current view.
      </div>
      <div className="modal-actions">
        <button className="button secondary" onClick={onClose}>
          Keep thinking
        </button>
        <button className="button primary" onClick={() => onExport(format)}>
          <ArrowDownToLine size={15} />
          Export map
        </button>
      </div>
    </Modal>
  );
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const groups = [
    {
      title: "FIND YOUR FLOW",
      shortcuts: [
        ["Command center", "Ctrl K"],
        ["Search this map", "Ctrl F"],
        ["New map", "N"],
        ["New idea", "A"],
        ["Sticky note", "S"],
      ],
    },
    {
      title: "A LITTLE LESS CLICKING",
      shortcuts: [
        ["Undo", "Ctrl Z"],
        ["Redo", "Ctrl Shift Z"],
        ["Copy / paste ideas", "Ctrl C / V"],
        ["Add a link or video", "L"],
        ["Add files, images or videos", "U"],
        ["Paste a link, image or file", "Ctrl V"],
        ["Show or hide the sidebar", "Ctrl \\"],
        ["Show or hide the top bar", "Ctrl Shift \\"],
        ["Focus mode: hide all bars", "Ctrl ."],
        ["Duplicate selection", "Ctrl D"],
        ["Select all", "Ctrl A"],
        ["Delete selection", "Delete"],
      ],
    },
    {
      title: "EXPLORE YOUR CANVAS",
      shortcuts: [
        ["Fit map to view", "F"],
        ["Hand tool", "H"],
        ["Selection tool", "V"],
        ["Pan temporarily", "Hold Space"],
        ["Open a nested map", "Double-click idea"],
        ["Add an idea", "Double-click canvas"],
        ["Clear / close", "Esc"],
      ],
    },
  ];
  return (
    <Modal
      title="Less clicking. More thinking."
      subtitle="A few shortcuts to keep up with your ideas. Use Cmd on Mac."
      onClose={onClose}
      className="shortcuts-modal"
    >
      <div className="shortcuts-grid">
        {groups.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            {group.shortcuts.map(([label, key]) => (
              <div className="shortcut-row" key={label}>
                <span>{label}</span>
                <kbd>{key}</kbd>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="modal-footnote">
        <Sparkles size={14} />
        Drag the dots on an idea to make a connection.
      </div>
    </Modal>
  );
}

export type PaletteItem = {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  icon?: typeof Plus;
  action: () => void;
  color?: string;
};
export function CommandDialog({
  onClose,
  items,
  query,
  onQuery,
}: {
  onClose: () => void;
  items: PaletteItem[];
  query: string;
  onQuery: (query: string) => void;
}) {
  const [index, setIndex] = useState(0);
  return (
    <Modal
      title="Find an idea. Make a move."
      onClose={onClose}
      className="command-modal"
    >
      <div className="command-input">
        <Search size={20} />
        <input
          autoFocus
          aria-label="Search ideas and commands"
          placeholder="Search ideas or type a command..."
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((i) => Math.min(i + 1, items.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => Math.max(i - 1, 0));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              items[index]?.action();
            }
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div className="command-list">
        <span className="command-section-label">
          {query ? "IDEAS & ACTIONS" : "MAKE YOUR NEXT MOVE"}
        </span>
        {items.slice(0, 20).map((item, i) => {
          const Icon = item.icon || Sparkles;
          return (
            <button
              key={item.id}
              className={`command-item ${index === i ? "selected" : ""}`}
              onMouseMove={() => setIndex(i)}
              onClick={item.action}
              ref={(el) => {
                if (i === index) el?.scrollIntoView({ block: "nearest" });
              }}
            >
              <Icon size={17} style={item.color ? { color: item.color } : {}} />
              <span>
                <strong>{item.label}</strong>
                {item.description && <small>{item.description}</small>}
              </span>
              {item.shortcut && <kbd>{item.shortcut}</kbd>}
              <ArrowRight size={13} className="command-enter" />
            </button>
          );
        })}
        {!items.length && (
          <div className="command-empty">
            <Search size={26} />
            <strong>No ideas or commands found.</strong>
            <span>Try a different word. Something will connect.</span>
          </div>
        )}
      </div>
      <div className="command-footer">
        <span>
          <kbd>Up</kbd>
          <kbd>Down</kbd> to explore
        </span>
        <span>
          <kbd>Enter</kbd> to choose
        </span>
      </div>
    </Modal>
  );
}
