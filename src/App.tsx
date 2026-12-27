import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
} from "@xyflow/react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  CloudCheck,
  Copy,
  CornerDownRight,
  Download,
  FilePlus2,
  Grid2X2,
  Hand,
  HardDrive,
  HelpCircle,
  Home,
  Layers2,
  LayoutList,
  Link2,
  Maximize,
  Menu,
  Minus,
  Scan,
  Spline,
  ImagePlus,
  CircleCheck,
  AlertCircle,
  MousePointer2,
  Network,
  PanelRight,
  Plus,
  Redo2,
  Search,
  Share2,
  Settings2,
  Sparkles,
  SquarePlus,
  Star,
  StickyNote,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import {
  COLORS,
  THEMES,
  searchGraph,
  type MediaRef,
  type LinkData,
  type Idea,
  type Relation,
  type ShapeName,
} from "./model";
import { ShapeTool } from "./components/ShapePicker";
import { FIT_OPTIONS, useWorkspace } from "./useWorkspace";
import IdeaNode, { NodeActionsContext } from "./components/IdeaNode";
import { MediaNode, MediaViewer } from "./components/MediaNode";
import {
  AddLinkDialog,
  LinkActionsContext,
  LinkNode,
  LinkPlayer,
  openExternal,
} from "./components/LinkNode";
import { normalizeUrl, opensInApp, parseLink } from "./links";
import { ExternalLink, FileUp, Globe, PanelLeft, PanelTop } from "lucide-react";
import Sidebar from "./components/Sidebar";
import WindowControls from "./components/WindowControls";
import { desktopBridge } from "./desktop";
import { EdgeInspector, NodeInspector } from "./components/Inspector";
import {
  CommandDialog,
  ExportDialog,
  LibraryDialog,
  NewMapDialog,
  SettingsDialog,
  ShareDialog,
  ShortcutsDialog,
  TemplatesDialog,
  type PaletteItem,
} from "./components/Dialogs";
import { IconButton, Modal } from "./components/ui";

const nodeTypes = { idea: IdeaNode, media: MediaNode, link: LinkNode };
const LAYOUT_KEY = "ideamap-layout";
const NARROW = "(max-width: 640px)";
type Dialog =
  | "new"
  | "rename"
  | "templates"
  | "library"
  | "settings"
  | "export"
  | "share"
  | "shortcuts"
  | "delete-project"
  | null;
type Tool = "select" | "hand" | "connect";
type MenuState = {
  type: "project" | "node" | "edge" | "canvas";
  x: number;
  y: number;
  position?: { x: number; y: number };
} | null;

function Workspace() {
  const w = useWorkspace();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [libraryFilter, setLibraryFilter] = useState("all");
  const [view, setView] = useState<"map" | "outline">("map");
  const [tool, setTool] = useState<Tool>("select");
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [findIndex, setFindIndex] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menu, setMenu] = useState<MenuState>(null);
  const [viewer, setViewer] = useState<MediaRef | null>(null);
  const [dragging, setDragging] = useState(false);
  const [player, setPlayer] = useState<LinkData | null>(null);
  const [linkDialog, setLinkDialog] = useState<{
    at?: { x: number; y: number };
  } | null>(null);
  const canvasFiles = useRef<HTMLInputElement>(null);
  const filesAt = useRef<{ x: number; y: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const findInput = useRef<HTMLInputElement>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const closeCommand = useCallback(() => {
    setCommandOpen(false);
    setCommandQuery("");
  }, []);
  // The details panel is only for ideas and notes; files and links have no side panel.
  const showInspector =
    w.inspector &&
    (w.node ? w.node.type !== "media" && w.node.type !== "link" : !!w.edge);
  const canInspect = w.node
    ? w.node.type !== "media" && w.node.type !== "link"
    : !!w.edge;
  // Which bars are showing; remembered between visits.
  const [layout, setLayout] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}");
      return { sidebar: saved.sidebar !== false, top: saved.top !== false };
    } catch {
      return { sidebar: true, top: true };
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    } catch {
      /* storage unavailable: the layout simply isn't remembered */
    }
  }, [layout]);
  // On phones the sidebar is a slide-in menu opened from the top bar, so both always stay.
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const query = matchMedia(NARROW);
    const onChange = () => setNarrow(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const showSidebar = layout.sidebar || narrow;
  const showTop = layout.top || narrow;
  const focusMode = !layout.sidebar && !layout.top;
  const toggleSidebar = () => setLayout((l) => ({ ...l, sidebar: !l.sidebar }));
  const toggleTop = () => setLayout((l) => ({ ...l, top: !l.top }));
  /** Focus mode hides every bar at once; toggling again brings them all back. */
  const toggleFocus = () => {
    if (focusMode) setLayout({ sidebar: true, top: true });
    else {
      setLayout({ sidebar: false, top: false });
      w.setInspector(false);
    }
  };
  const isDark = !["Light", "Paper", "Monochrome"].includes(w.settings.theme);
  // In the Electron desktop app the native title bar is gone, so the UI adds its own controls.
  const inDesktop = !!desktopBridge();
  const canvasRef = useRef<HTMLDivElement>(null);

  // Keep a fitted map visible when panels resize the drawing area. Respect manual zoom.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || view !== "map") return;
    let previous = el.getBoundingClientRect();
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const nodes = w.flow.getNodes();
        if (nodes.length && (previous.width !== contentRect.width || previous.height !== contentRect.height)) {
          const b = w.flow.getNodesBounds(nodes);
          const { x, y, zoom } = w.flow.getViewport();
          const left = x + b.x * zoom;
          const top = y + b.y * zoom;
          if (left >= 0 && top >= 0 && left + b.width * zoom <= previous.width &&
              top + b.height * zoom <= previous.height) w.fit();
        }
        previous = contentRect;
      }, 100);
    });
    observer.observe(el);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [view, w.flow, w.fit]);

  useEffect(() => {
    const savedView = w.graph.viewport;
    const timer = setTimeout(() => {
      if (view === "map") {
        if (savedView) void w.flow.setViewport(savedView, { duration: 250 });
        else w.fit();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [w.activeId, w.path, view, w.fit]);
  useEffect(() => {
    setQuery("");
    setFindOpen(false);
    setLinkFrom(null);
  }, [w.activeId, w.path]);
  useEffect(() => {
    const close = (event: globalThis.MouseEvent) => {
      if (!(event.target as HTMLElement).closest("[data-menu-root]"))
        setMenu(null);
    };
    if (menu) window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const openMap = (id: string) => {
    w.openMap(id);
    setDialog(null);
    setView("map");
    setMobileOpen(false);
  };
  const create = (name: string, template: string, description = "") => {
    w.create(name, template, description);
    setDialog(null);
    setView("map");
    setMobileOpen(false);
  };
  const add = (note = false, position?: { x: number; y: number }, shape?: ShapeName) => {
    w.add(note, position, shape);
    setTool("select");
    setView("map");
  };
  const drill = (id: string) => {
    w.drill(id);
    setView("map");
  };
  const library = (filter: string) => {
    setLibraryFilter(filter);
    setDialog("library");
    setMobileOpen(false);
  };
  const openSearch = () => {
    setFindOpen(true);
    setTimeout(() => findInput.current?.focus(), 40);
  };
  const matches = useMemo(
    () =>
      w.graph.nodes.filter((n) =>
        `${n.data.label} ${n.data.notes} ${n.data.tags.join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [w.graph.nodes, query],
  );
  const nextMatch = () => {
    if (matches.length) {
      const index = findIndex % matches.length;
      w.selectNode(matches[index].id, true);
      setFindIndex(index + 1);
    }
  };
  const nodes = useMemo(
    () =>
      w.graph.nodes.map((n) => ({
        ...n,
        selected: n.selected || n.id === w.nodeId,
        data: {
          ...n.data,
          dimmed:
            !!query &&
            !`${n.data.label} ${n.data.notes} ${n.data.tags.join(" ")}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        },
      })),
    [w.graph.nodes, w.nodeId, query],
  );
  const edges = useMemo(
    () =>
      w.graph.edges.map((e) => ({
        ...e,
        selected: e.selected || e.id === w.edgeId,
      })),
    [w.graph.edges, w.edgeId],
  );
  const viewAttachment = (attachment: MediaRef) => setViewer(attachment);

  /** The idea card under a screen point, found by its on-screen rectangle. */
  const ideaAt = (x: number, y: number) =>
    Array.from(document.querySelectorAll<HTMLElement>(".react-flow__node-idea"))
      .find((el) => {
        const r = el.getBoundingClientRect();
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      })
      ?.getAttribute("data-id") ?? undefined;
  /** Dropped on an idea: placed beside it and connected. Anywhere else: placed at the drop point. */
  const dropAt = (x: number, y: number) => {
    const under = ideaAt(x, y);
    return under
      ? { nodeId: under, link: true }
      : { at: w.flow.screenToFlowPosition({ x, y }), exact: true };
  };
  /** Pasted or uploaded items go beside the selected idea (connected to it), or mid-screen. */
  const placement = (): {
    nodeId?: string;
    link?: boolean;
    at?: { x: number; y: number };
  } => {
    if (w.node && w.node.type === "idea")
      return { nodeId: w.node.id, link: true };
    const r = document.querySelector(".canvas-shell")?.getBoundingClientRect();
    return {
      at: w.flow.screenToFlowPosition({
        x: (r?.left ?? 0) + (r?.width ?? 800) / 2,
        y: (r?.top ?? 0) + (r?.height ?? 600) / 2,
      }),
    };
  };
  const linkActions = useMemo(
    () => ({
      open: (link: LinkData) => {
        const info = parseLink(link.url, link.embedId);
        if (opensInApp(info)) setPlayer(link);
        else openExternal(info.url);
      },
    }),
    [],
  );
  /** Opens a file or link item: viewer, in-app player, or a new tab for plain websites. */
  const openItem = (node: Idea) => {
    if (node.type === "media" && node.data.media) setViewer(node.data.media);
    else if (node.type === "link" && node.data.link)
      linkActions.open({
        ...node.data.link,
        title: node.data.link.title || node.data.label,
      });
  };
  const pickFiles = (at: { x: number; y: number } | null = null) => {
    filesAt.current = at;
    canvasFiles.current?.click();
  };

  // Paste files (screenshots, documents) anywhere outside text fields; otherwise paste copied ideas.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) ||
        t.isContentEditable ||
        dialog ||
        commandOpen ||
        viewer
      )
        return;
      const files = Array.from(e.clipboardData?.files ?? []);
      const text = e.clipboardData?.getData("text/plain") ?? "";
      // Items copied inside the app win when they are the newest thing on the clipboard.
      const ownCopy = w.preferInternal(text);
      const url = ownCopy ? null : normalizeUrl(text);
      if (ownCopy) {
        e.preventDefault();
        w.paste();
      } else if (files.length) {
        e.preventDefault();
        void w.ingest(files, placement());
      } else if (url) {
        e.preventDefault();
        w.addLink(url, placement());
      } else if (w.clipboard.current) {
        e.preventDefault();
        w.paste();
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const onNodeClick = (_event: MouseEvent, node: Idea) => {
    if (tool === "connect") {
      if (linkFrom && linkFrom !== node.id) {
        w.connect({
          source: linkFrom,
          target: node.id,
          sourceHandle:
            (w.graph.nodes.find((n) => n.id === linkFrom)?.position.x || 0) >
            node.position.x
              ? "left"
              : "right",
          targetHandle:
            (w.graph.nodes.find((n) => n.id === linkFrom)?.position.x || 0) >
            node.position.x
              ? "right"
              : "left",
        });
        setLinkFrom(null);
        setTool("select");
      } else {
        setLinkFrom(node.id);
        w.notify("Now choose the idea you want to connect to.");
      }
    }
    w.setNodeId(node.id);
    w.setEdgeId(null);
    w.setInspector(tool !== "connect");
  };
  const showMenu = (
    event: MouseEvent,
    type: NonNullable<MenuState>["type"],
    position?: { x: number; y: number },
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = type === "project" ? rect.right - 215 : event.clientX;
    const y = type === "project" ? rect.bottom + 6 : event.clientY;
    setMenu({
      type,
      x: Math.max(12, Math.min(x, innerWidth - 230)),
      y: Math.max(12, Math.min(y, innerHeight - 305)),
      position,
    });
  };
  const menuAction = (action: () => void) => {
    setMenu(null);
    action();
  };

  const commandItems: PaletteItem[] = (() => {
    const action = (fn: () => void) => () => {
      closeCommand();
      fn();
    };
    const commands: PaletteItem[] = [
      {
        id: "add",
        label: "Add a new idea",
        shortcut: "A",
        icon: SquarePlus,
        action: action(() => add()),
      },
      {
        id: "note",
        label: "Add a sticky note",
        shortcut: "S",
        icon: StickyNote,
        action: action(() => add(true)),
      },
      {
        id: "link",
        label: "Add a link or video",
        shortcut: "L",
        icon: Globe,
        action: action(() => setLinkDialog({})),
      },
      {
        id: "files",
        label: "Add files, images or videos",
        shortcut: "U",
        icon: FileUp,
        action: action(() => pickFiles()),
      },
      {
        id: "sidebar",
        label: layout.sidebar ? "Hide the sidebar" : "Show the sidebar",
        shortcut: "Ctrl \\",
        icon: PanelLeft,
        action: action(toggleSidebar),
      },
      {
        id: "topbar",
        label: layout.top ? "Hide the top bar" : "Show the top bar",
        shortcut: "Ctrl Shift \\",
        icon: PanelTop,
        action: action(toggleTop),
      },
      {
        id: "focus",
        label: focusMode ? "Leave focus mode" : "Focus mode: hide all bars",
        shortcut: "Ctrl .",
        icon: Maximize,
        action: action(toggleFocus),
      },
      {
        id: "new",
        label: "Create a new map",
        shortcut: "N",
        icon: FilePlus2,
        action: action(() => setDialog("new")),
      },
      {
        id: "fit",
        label: "Fit map to view",
        shortcut: "F",
        icon: Maximize,
        action: action(w.fit),
      },
      {
        id: "undo",
        label: "Undo last change",
        shortcut: "Ctrl Z",
        icon: Undo2,
        action: action(() => w.undo()),
      },
      {
        id: "redo",
        label: "Redo last change",
        shortcut: "Ctrl Shift Z",
        icon: Redo2,
        action: action(() => w.undo(true)),
      },
      {
        id: "export",
        label: "Export this map",
        icon: Download,
        action: action(() => setDialog("export")),
      },
      {
        id: "import",
        label: "Import a map",
        icon: ArrowDownToLine,
        action: action(() => fileInput.current?.click()),
      },
      {
        id: "save",
        label: "Save now",
        shortcut: "Ctrl S",
        icon: CloudCheck,
        action: action(w.saveNow),
      },
      {
        id: "backup",
        label: "Back up this map",
        icon: HardDrive,
        action: action(() => w.backup()),
      },
      {
        id: "grid",
        label: "Toggle canvas grid",
        icon: Grid2X2,
        action: action(() => w.setSettings((s) => ({ ...s, grid: !s.grid }))),
      },
      {
        id: "settings",
        label: "Workspace settings",
        icon: Settings2,
        action: action(() => setDialog("settings")),
      },
      {
        id: "shortcuts",
        label: "Keyboard shortcuts",
        shortcut: "?",
        icon: HelpCircle,
        action: action(() => setDialog("shortcuts")),
      },
    ];
    const q = commandQuery.trim().toLowerCase();
    if (!q) return commands.slice(0, 9);
    const results: PaletteItem[] = searchGraph(w.project.graph, q)
      .slice(0, 8)
      .map(({ node, path }) => ({
        id: `node-${path.join("-")}-${node.id}`,
        label: node.data.label,
        description: path.length
          ? "Inside a nested map"
          : `Idea in ${w.project.name}`,
        color: COLORS[node.data.color].ink,
        icon: Sparkles,
        action: action(() => {
          w.setPath(path);
          w.setNodeId(node.id);
          w.setEdgeId(null);
          w.setInspector(true);
          setView("map");
          setTimeout(() => {
            void w.flow.setCenter(node.position.x + 110, node.position.y + 60, {
              zoom: 1,
              duration: 400,
            });
          }, 180);
        }),
      }));
    const themes: PaletteItem[] = THEMES.map((theme) => ({
      id: `theme-${theme}`,
      label: `Theme: ${theme}`,
      icon: Settings2,
      action: action(() => w.setSettings((s) => ({ ...s, theme }))),
    }));
    const fuzzy = (text: string) => {
      let index = 0;
      for (const char of text.toLowerCase()) if (char === q[index]) index++;
      return index === q.length;
    };
    return [
      ...results,
      ...[...commands, ...themes].filter((c) => fuzzy(c.label)),
    ].slice(0, 20);
  })();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      const input = e.target as HTMLElement;
      const editing =
        ["INPUT", "TEXTAREA", "SELECT"].includes(input.tagName) ||
        input.isContentEditable;
      if (mod && (key === "k" || key === "p")) {
        e.preventDefault();
        setCommandOpen((o) => !o);
        setCommandQuery("");
        return;
      }
      if (mod && key === "s") {
        e.preventDefault();
        w.saveNow();
        return;
      }
      if (dialog || commandOpen || viewer || player || linkDialog) return;
      if (mod && key === "f") {
        e.preventDefault();
        openSearch();
        return;
      }
      if (mod && e.code === "Backslash") {
        e.preventDefault();
        if (e.shiftKey) toggleTop();
        else toggleSidebar();
        return;
      }
      if (mod && e.code === "Period") {
        e.preventDefault();
        toggleFocus();
        return;
      }
      if (key === "escape") {
        setFindOpen(false);
        setQuery("");
        setMenu(null);
        setLinkFrom(null);
        w.clear();
        return;
      }
      if (editing) return;
      if (mod) {
        if (key === "z") {
          e.preventDefault();
          w.undo(e.shiftKey);
        } else if (key === "y") {
          e.preventDefault();
          w.undo(true);
        } else if (key === "c") {
          // No preventDefault: the browser's copy event mirrors the items to the system clipboard.
          w.copy();
        } else if (key === "d") {
          e.preventDefault();
          w.duplicate();
        } else if (key === "a") {
          e.preventDefault();
          w.commit(
            (g) => ({
              ...g,
              nodes: g.nodes.map((n) => ({ ...n, selected: true })),
            }),
            false,
          );
          w.setNodeId(null);
          w.setEdgeId(null);
          w.setInspector(false);
        }
        return;
      }
      if (key === "delete" || key === "backspace") {
        e.preventDefault();
        w.remove();
      }
      if (key === "a") add();
      if (key === "s") add(true);
      if (key === "l") {
        e.preventDefault();
        setLinkDialog({});
      }
      if (key === "u") pickFiles();
      if (key === "n") setDialog("new");
      if (key === "f") w.fit();
      if (key === "h") setTool("hand");
      if (key === "v") setTool("select");
      if (key === "c") {
        setTool("connect");
        w.notify("Choose two ideas to connect, or drag between their dots.");
      }
      if (key === "?") setDialog("shortcuts");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const title = w.trail.length
    ? w.trail[w.trail.length - 1].label
    : w.project.name;
  const toolbar = (
    <motion.div
      className="canvas-toolbar"
      role="toolbar"
      aria-label="Canvas tools"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <IconButton
        label="Select (V)"
        active={tool === "select"}
        onClick={() => {
          setTool("select");
          setLinkFrom(null);
        }}
      >
        <MousePointer2 size={20} fill={tool === "select" ? "currentColor" : "none"} />
      </IconButton>
      <IconButton
        label="Pan canvas (H)"
        active={tool === "hand"}
        onClick={() => setTool("hand")}
      >
        <Hand size={20} />
      </IconButton>
      <span className="toolbar-divider" />
      <IconButton label="Add idea (A)" onClick={() => add()}>
        <SquarePlus size={21} />
      </IconButton>
      <ShapeTool onSelect={(shape) => add(false, undefined, shape)} />
      <IconButton label="Add sticky note (S)" onClick={() => add(true)}>
        <StickyNote size={20} />
      </IconButton>
      <IconButton
        label="Add a link or video (L)"
        onClick={() => setLinkDialog({})}
      >
        <Link2 size={20} />
      </IconButton>
      <IconButton label="Add files (U)" onClick={() => pickFiles()}>
        <ImagePlus size={20} />
      </IconButton>
      <IconButton
        label="Connect ideas (C)"
        active={tool === "connect"}
        onClick={() => {
          setTool("connect");
          setLinkFrom(null);
          w.notify("Choose two ideas, or drag between their dots.");
        }}
      >
        <Spline size={20} />
      </IconButton>
    </motion.div>
  );
  return (
    <div
      className={`app theme-${w.settings.theme.toLowerCase().replace(/\s+/g, "-")} ${isDark ? "dark-theme" : ""}${showSidebar ? "" : " sidebar-hidden"}${showTop ? "" : " top-hidden"}${inDesktop ? " in-desktop" : ""}`}
    >
      <Sidebar
        projects={w.projects}
        activeId={w.activeId}
        onOpen={openMap}
        onNew={() => setDialog("new")}
        onSearch={() => {
          setMobileOpen(false);
          setCommandQuery("");
          setCommandOpen(true);
        }}
        onLibrary={library}
        onTemplates={() => setDialog("templates")}
        onImport={() => fileInput.current?.click()}
        onSettings={() => setDialog("settings")}
        onHelp={() => setDialog("shortcuts")}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        onHide={() => setLayout((l) => ({ ...l, sidebar: false }))}
      />
      <div className="workspace">
        <AnimatePresence initial={false}>
          {showTop && (
            <motion.div
              key="global-header"
              className="bar-reveal"
              style={{ overflow: "hidden" }}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.4, 0, 0.2, 1] }}
            >
              <header className="global-header">
                <IconButton
                  label="Open navigation"
                  className="mobile-menu-button"
                  onClick={() => setMobileOpen(true)}
                >
                  <Menu size={20} />
                </IconButton>
                {w.path.length > 0 && (
                  <IconButton label="Go up one level" onClick={() => w.goUp(w.path.length - 1)}>
                    <ArrowLeft size={18} />
                  </IconButton>
                )}
                <h1 title={title}>{title}</h1>
                <IconButton label="Map options" onClick={(e) => showMenu(e, "project")}>
                  <ChevronDown size={17} />
                </IconButton>
                <IconButton className="favorite-button" onClick={() => w.favorite(w.activeId)}
                  label={w.project.favorite ? "Remove map from favorites" : "Favorite this map"}>
                  <Star size={18} fill={w.project.favorite ? "#ffc64c" : "none"}
                    color={w.project.favorite ? "#eaaa22" : "currentColor"} />
                </IconButton>
                <button className={"save-indicator " + w.saveState} onClick={w.saveNow}
                  title="Save to this device (Ctrl S)">
                  {w.saveState === "error" ? <AlertCircle size={16} /> : <CircleCheck size={16} />}
                  {w.saveState === "saved" ? "Saved locally" : w.saveState === "saving" ? "Saving…" : "Save failed"}
                </button>
                <div className="header-actions">
                  <IconButton
                    label="Undo (Ctrl Z)"
                    disabled={!w.history.current.past.length}
                    onClick={() => w.undo()}
                  >
                    <Undo2 size={18} />
                  </IconButton>
                  <IconButton
                    label="Redo (Ctrl Shift Z)"
                    disabled={!w.history.current.future.length}
                    onClick={() => w.undo(true)}
                  >
                    <Redo2 size={18} />
                  </IconButton>
                  <span className="toolbar-divider" />
                  <IconButton label="Search this map" className="map-search-button" onClick={openSearch}>
                    <Search size={18} />
                  </IconButton>
                  {!inDesktop && location.protocol !== "file:" && (
                    <IconButton label="Share" onClick={() => setDialog("share")}>
                      <Share2 size={18} />
                    </IconButton>
                  )}
                  <button className="header-export" aria-label="Export" onClick={() => setDialog("export")}>
                    <Download size={16} />
                    <span>Export</span>
                  </button>
                </div>
                <WindowControls />
              </header>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="workspace-body">
          <main className="main-area">
            <section className={view === "map" ? "map-header" : "map-header outline-header"}>
              <div className="map-tabbar">
                {!showTop && (
                  <span className="tabbar-title" title={title}>
                    {title}
                  </span>
                )}
                <div className="view-tabs">
                  <button
                    className={view === "map" ? "active" : ""}
                    onClick={() => setView("map")}
                  >
                    <Network size={15} />
                    Map
                  </button>
                  <button
                    className={view === "outline" ? "active" : ""}
                    onClick={() => setView("outline")}
                  >
                    <LayoutList size={15} />
                    Outline
                  </button>
                </div>
                <div
                  className="layout-toggles"
                  role="group"
                  aria-label="Show or hide panels"
                >
                  <IconButton
                    label={`${layout.sidebar ? "Hide" : "Show"} sidebar (Ctrl \\)`}
                    className="layout-toggle-sidebar"
                    active={layout.sidebar}
                    aria-pressed={layout.sidebar}
                    onClick={toggleSidebar}
                  >
                    <PanelLeft size={16} />
                  </IconButton>
                  <IconButton
                    label={`${layout.top ? "Hide" : "Show"} top bar (Ctrl Shift \\)`}
                    className="layout-toggle-top"
                    active={layout.top}
                    aria-pressed={layout.top}
                    onClick={toggleTop}
                  >
                    <PanelTop size={16} />
                  </IconButton>
                  <IconButton
                    label={
                      showInspector
                        ? "Hide details panel"
                        : canInspect
                          ? "Show details panel"
                          : "Select an idea to see its details"
                    }
                    active={showInspector}
                    aria-pressed={showInspector}
                    disabled={!showInspector && !canInspect}
                    onClick={() => w.setInspector(!showInspector)}
                  >
                    <PanelRight size={16} />
                  </IconButton>
                  <span className="toolbar-divider" />
                  <IconButton label={focusMode ? "Exit focus mode" : "Focus mode (Ctrl .)"} active={focusMode} onClick={toggleFocus}>
                    <Scan size={17} />
                  </IconButton>
                </div>
                {!showTop && <WindowControls />}
              </div>
            </section>
            <div
              ref={canvasRef}
              className={`canvas-shell tool-${tool}`}
              onDragOver={(e) => {
                const types = e.dataTransfer.types;
                if (
                  types.includes("Files") ||
                  types.includes("text/uri-list")
                ) {
                  e.preventDefault();
                  setDragging(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                  setDragging(false);
              }}
              onDrop={(e) => {
                setDragging(false);
                const files = Array.from(e.dataTransfer.files);
                if (files.length) {
                  e.preventDefault();
                  void w.ingest(files, dropAt(e.clientX, e.clientY));
                  return;
                }
                // Links dragged in from another tab or app.
                const uri =
                  e.dataTransfer
                    .getData("text/uri-list")
                    .split(/\r?\n/)
                    .find((line) => line && !line.startsWith("#")) ||
                  e.dataTransfer.getData("text/plain");
                const url = normalizeUrl(uri, true);
                if (!url) return;
                e.preventDefault();
                w.addLink(url, dropAt(e.clientX, e.clientY));
              }}
            >
              {dragging && (
                <div className="drop-overlay">
                  <span>Drop files or links to add them to your map</span>
                  <small>
                    Drop onto an idea to place them beside it, connected
                  </small>
                </div>
              )}
              <input
                ref={canvasFiles}
                type="file"
                multiple
                hidden
                tabIndex={-1}
                data-testid="canvas-file-input"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (files.length)
                    void w.ingest(
                      files,
                      filesAt.current
                        ? { at: filesAt.current, exact: true }
                        : placement(),
                    );
                  filesAt.current = null;
                }}
              />
              {view === "map" ? (
                <LinkActionsContext.Provider value={linkActions}>
                  <NodeActionsContext.Provider
                    value={{
                      openInside: drill,
                      openMenu: (id, event) => {
                        w.selectNode(id);
                        showMenu(event, "node");
                      },
                    }}
                  >
                    <ReactFlow<Idea, Relation>
                      nodes={nodes}
                      edges={edges}
                      nodeTypes={nodeTypes}
                      onNodesChange={(changes) =>
                        w.commit(
                          (g) => ({
                            ...g,
                            nodes: applyNodeChanges(changes, g.nodes),
                          }),
                          false,
                        )
                      }
                      onEdgesChange={(changes) =>
                        w.commit(
                          (g) => ({
                            ...g,
                            edges: applyEdgeChanges(changes, g.edges),
                          }),
                          false,
                        )
                      }
                      onConnect={w.connect}
                      connectionMode={ConnectionMode.Loose}
                      onNodeClick={onNodeClick}
                      onNodeDoubleClick={(_e, n) =>
                        n.type === "media" || n.type === "link"
                          ? openItem(n)
                          : drill(n.id)
                      }
                      onNodeDragStart={(_e, n) => {
                        w.snapshot();
                        w.setNodeId(n.id);
                        w.setEdgeId(null);
                      }}
                      onSelectionDragStart={() => w.snapshot()}
                      onNodeDragStop={() =>
                        w.replaceProjects((p) =>
                          p.map((item) =>
                            item.id === w.activeId
                              ? { ...item, updatedAt: Date.now() }
                              : item,
                          ),
                        )
                      }
                      onEdgeClick={(_e, edge) => w.selectEdge(edge.id)}
                      onPaneClick={() => {
                        w.clear();
                        setLinkFrom(null);
                      }}
                      onDoubleClick={(e) => {
                        if (
                          (e.target as HTMLElement).classList.contains(
                            "react-flow__pane",
                          )
                        )
                          add(
                            e.altKey,
                            w.flow.screenToFlowPosition({
                              x: e.clientX,
                              y: e.clientY,
                            }),
                          );
                      }}
                      onNodeContextMenu={(e, n) => {
                        w.selectNode(n.id);
                        showMenu(e, "node");
                      }}
                      onEdgeContextMenu={(e, edge) => {
                        w.selectEdge(edge.id);
                        showMenu(e, "edge");
                      }}
                      onPaneContextMenu={(e) =>
                        showMenu(
                          e as MouseEvent,
                          "canvas",
                          w.flow.screenToFlowPosition({
                            x: e.clientX,
                            y: e.clientY,
                          }),
                        )
                      }
                      onMove={(_e, v) => setZoom(v.zoom)}
                      onMoveEnd={(_e, viewport) =>
                        w.commit((g) => ({ ...g, viewport }), false)
                      }
                      defaultViewport={w.graph.viewport}
                      minZoom={0.2}
                      maxZoom={2.5}
                      fitView={!w.graph.viewport}
                      fitViewOptions={FIT_OPTIONS}
                      zoomOnDoubleClick={false}
                      panOnDrag={tool === "hand" ? true : [1, 2]}
                      selectionOnDrag={tool === "select"}
                      nodesDraggable={tool !== "hand"}
                      deleteKeyCode={null}
                      multiSelectionKeyCode={["Meta", "Control", "Shift"]}
                      snapToGrid={w.settings.snap}
                      snapGrid={[22, 22]}
                      connectionRadius={28}
                      defaultEdgeOptions={{
                        type: "default",
                        style: { strokeWidth: 1.5, stroke: "#b9bdaf" },
                      }}
                      proOptions={{ hideAttribution: true }}
                      colorMode={isDark ? "dark" : "light"}
                    >
                      {w.settings.grid && (
                        <Background
                          variant={BackgroundVariant.Dots}
                          gap={22}
                          size={1.1}
                          color={isDark ? "#4b514b" : "#d5d9e6"}
                        />
                      )}
                      {w.settings.minimap && w.graph.nodes.length > 0 && (
                        <MiniMap
                          className="map-minimap"
                          pannable
                          zoomable
                          nodeColor={(n) =>
                            n.data.kind === "root"
                              ? "#5050ef"
                              : COLORS[
                                  (n.data.color as keyof typeof COLORS) ||
                                    "neutral"
                                ].dot
                          }
                          nodeStrokeColor="transparent"
                          nodeBorderRadius={5}
                          maskColor={
                            isDark
                              ? "rgba(20,25,20,.45)"
                              : "rgba(248,250,244,.55)"
                          }
                          ariaLabel="Map overview. Drag to navigate."
                        />
                      )}
                    </ReactFlow>
                  </NodeActionsContext.Provider>
                </LinkActionsContext.Provider>
              ) : (
                <div className="outline-view">
                  <div className="outline-heading">
                    <span>
                      {w.graph.nodes.length} ideas, a little more organized.
                    </span>
                    <button
                      className="button secondary small"
                      onClick={() => add()}
                    >
                      <Plus size={14} />
                      Add idea
                    </button>
                  </div>
                  <div className="outline-table">
                    <div className="outline-table-head">
                      <span>IDEA</span>
                      <span>NOTES</span>
                      <span>CONNECTIONS</span>
                      <span />
                    </div>
                    {w.graph.nodes
                      .filter(
                        (n) =>
                          !query ||
                          `${n.data.label} ${n.data.notes}`
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                      )
                      .map((n) => (
                        <div
                          key={n.id}
                          className={`outline-row ${w.nodeId === n.id ? "selected" : ""}`}
                        >
                          <button
                            className="outline-name"
                            onClick={() => w.selectNode(n.id)}
                          >
                            <span
                              style={{
                                background: COLORS[n.data.color].fill,
                                color: COLORS[n.data.color].ink,
                              }}
                            >
                              {n.data.kind === "note" ? (
                                <StickyNote size={16} />
                              ) : (
                                <Sparkles size={16} />
                              )}
                            </span>
                            <strong>{n.data.label || "Untitled idea"}</strong>
                          </button>
                          <button
                            className="outline-notes"
                            onClick={() => w.selectNode(n.id)}
                          >
                            {n.data.notes || "Add a little context..."}
                          </button>
                          <span className="outline-links">
                            <Link2 size={13} />
                            {
                              w.graph.edges.filter(
                                (e) => e.source === n.id || e.target === n.id,
                              ).length
                            }
                          </span>
                          <IconButton
                            label={`Open inside ${n.data.label}`}
                            onClick={() => drill(n.id)}
                          >
                            <ArrowUpRight size={15} />
                          </IconButton>
                        </div>
                      ))}
                  </div>
                </div>
              )}
              {w.path.length > 0 && (
                <div className="canvas-breadcrumb">
                  <button onClick={() => w.goUp(0)} aria-label="Go to root map">
                    <Home size={13} />
                  </button>
                  {w.trail.map((item, i) => (
                    <span key={item.id}>
                      <ChevronRight size={12} />
                      <button onClick={() => w.goUp(i + 1)}>
                        {item.label}
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {view === "map" && (
                <>
                  {toolbar}
                  <div className="canvas-zoom">
                    <div className="zoom-controls">
                      <IconButton
                        label="Zoom out"
                        onClick={() => w.flow.zoomOut({ duration: 220 })}
                      >
                        <Minus size={16} />
                      </IconButton>
                      <button
                        className="zoom-label"
                        onClick={() => w.flow.zoomTo(1, { duration: 300 })}
                        aria-label="Reset zoom to 100 percent"
                      >
                        {Math.round(zoom * 100)}
                        <span>%</span>
                      </button>
                      <IconButton
                        label="Zoom in"
                        onClick={() => w.flow.zoomIn({ duration: 220 })}
                      >
                        <Plus size={16} />
                      </IconButton>
                      <span className="toolbar-divider" />
                      <IconButton label="Fit to view (F)" onClick={w.fit}>
                        <Maximize size={16} />
                      </IconButton>
                    </div>
                    <IconButton
                      label={
                        w.settings.minimap ? "Hide overview" : "Show overview"
                      }
                      active={w.settings.minimap}
                      className="overview-toggle"
                      onClick={() =>
                        w.setSettings((s) => ({ ...s, minimap: !s.minimap }))
                      }
                    >
                      <Layers2 size={17} />
                    </IconButton>
                  </div>
                  <div className="canvas-count">
                    <Network size={15} /><span>{w.graph.nodes.length} {w.graph.nodes.length === 1 ? "idea" : "ideas"}</span>
                    <i />
                    <span>{w.graph.edges.length} {w.graph.edges.length === 1 ? "connection" : "connections"}</span>
                  </div>
                </>
              )}
              <AnimatePresence>
                {findOpen && (
                  <motion.div
                    className="find-panel"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    <Search size={16} />
                    <input
                      ref={findInput}
                      aria-label="Search this map"
                      placeholder="Find an idea..."
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setFindIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") nextMatch();
                        if (e.key === "Escape") {
                          setQuery("");
                          setFindOpen(false);
                        }
                      }}
                    />
                    <span>{query ? `${matches.length} found` : ""}</span>
                    <IconButton
                      label="Next search result"
                      disabled={!query || !matches.length}
                      onClick={nextMatch}
                    >
                      <ChevronDown size={15} />
                    </IconButton>
                    <IconButton
                      label="Close search"
                      onClick={() => {
                        setFindOpen(false);
                        setQuery("");
                      }}
                    >
                      <X size={15} />
                    </IconButton>
                  </motion.div>
                )}
              </AnimatePresence>
              {!w.graph.nodes.length && (
                <div className="empty-canvas">
                  <span>
                    <Sparkles size={32} strokeWidth={1.4} />
                  </span>
                  <h2>A little space. A lot of possibility.</h2>
                  <p>Every big idea begins with a small one.</p>
                  <button className="button primary" onClick={() => add()}>
                    <Plus size={16} />
                    Add your first idea
                  </button>
                  <small>Or double-click anywhere on the canvas.</small>
                </div>
              )}
            </div>
          </main>
          <AnimatePresence initial={false}>
            {showInspector && (
              <motion.aside
                className="inspector"
                key="inspector"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                {w.node ? (
                  <NodeInspector
                    node={w.node}
                    nodes={w.graph.nodes}
                    edges={w.graph.edges}
                    onChange={w.updateNode}
                    onClose={() => w.setInspector(false)}
                    onDuplicate={w.duplicate}
                    onDelete={w.remove}
                    onDrill={() => w.node && drill(w.node.id)}
                    onEdge={w.selectEdge}
                    onAttach={w.attach}
                    onViewAttachment={viewAttachment}
                  />
                ) : w.edge ? (
                  <EdgeInspector
                    edge={w.edge}
                    nodes={w.graph.nodes}
                    onChange={w.updateEdge}
                    onClose={() => w.setInspector(false)}
                    onReverse={() =>
                      w.edge &&
                      w.updateEdge({
                        source: w.edge.target,
                        target: w.edge.source,
                        sourceHandle: w.edge.targetHandle || "left",
                        targetHandle: w.edge.sourceHandle || "right",
                      })
                    }
                    onDelete={w.remove}
                  />
                ) : null}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.md,.markdown"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (await w.importFile(file)) {
            setDialog(null);
            setView("map");
          }
        }}
      />
      <AnimatePresence>
        {dialog === "new" && (
          <NewMapDialog key="new" onClose={closeDialog} onCreate={create} />
        )}
        {dialog === "rename" && (
          <NewMapDialog
            key="rename"
            rename={w.project}
            onRename={(name, desc) => {
              w.rename(name, desc);
              closeDialog();
            }}
            onClose={closeDialog}
            onCreate={create}
          />
        )}
        {dialog === "templates" && (
          <TemplatesDialog
            key="templates"
            onClose={closeDialog}
            onSelect={create}
          />
        )}
        {dialog === "library" && (
          <LibraryDialog
            key="library"
            projects={w.projects}
            initialFilter={libraryFilter}
            onClose={closeDialog}
            onOpen={openMap}
            onNew={() => setDialog("new")}
            onFavorite={w.favorite}
          />
        )}
        {dialog === "settings" && (
          <SettingsDialog
            key="settings"
            settings={w.settings}
            onChange={(value) => w.setSettings((s) => ({ ...s, ...value }))}
            onClose={closeDialog}
            backups={w.backups.filter((item) => item.project.id === w.activeId)}
            onBackup={() => w.backup()}
            onRestore={(item) => {
              w.restore(item);
              closeDialog();
            }}
            onExportWorkspace={w.exportWorkspace}
            storageDir={w.storageDir}
            onChooseStorageDir={() => void w.chooseStorageDir()}
          />
        )}
        {dialog === "share" && (
          <ShareDialog key="share" project={w.project} onClose={closeDialog} />
        )}
        {dialog === "export" && (
          <ExportDialog
            key="export"
            project={w.project}
            onClose={closeDialog}
            onExport={(format) => {
              w.exportMap(format);
              closeDialog();
            }}
          />
        )}
        {dialog === "shortcuts" && (
          <ShortcutsDialog key="shortcuts" onClose={closeDialog} />
        )}
        {dialog === "delete-project" && (
          <Modal
            key="delete-project"
            title="Let this map go?"
            subtitle={`"${w.project.name}" and everything inside it will be deleted.`}
            onClose={closeDialog}
          >
            <div className="delete-map-content">
              <Trash2 size={28} />
              <p>
                Some ideas have had their moment. If you might want this one
                back, export a copy before deleting.
              </p>
              <button
                className="inline-link"
                onClick={() => setDialog("export")}
              >
                Export a copy first
                <ArrowUpRight size={13} />
              </button>
            </div>
            <div className="modal-actions">
              <button className="button secondary" onClick={closeDialog}>
                Keep this map
              </button>
              <button
                className="button danger"
                onClick={() => {
                  w.deleteMap();
                  closeDialog();
                }}
              >
                <Trash2 size={14} />
                Delete map
              </button>
            </div>
          </Modal>
        )}
        {commandOpen && (
          <CommandDialog
            key="commands"
            onClose={closeCommand}
            items={commandItems}
            query={commandQuery}
            onQuery={setCommandQuery}
          />
        )}
        {viewer && (
          <MediaViewer
            key="viewer"
            item={viewer}
            onClose={() => setViewer(null)}
          />
        )}
        {player && (
          <LinkPlayer
            key="player"
            link={player}
            onClose={() => setPlayer(null)}
          />
        )}
        {linkDialog && (
          <AddLinkDialog
            key="add-link"
            near={
              !linkDialog.at && w.node?.type === "idea"
                ? w.node.data.label
                : undefined
            }
            onClose={() => setLinkDialog(null)}
            onAdd={(url, title) => {
              const target = linkDialog.at
                ? { at: linkDialog.at, exact: true }
                : placement();
              setLinkDialog(null);
              w.addLink(url, target, title);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {w.toast && (
          <motion.div
            role="status"
            className={`toast ${w.toast.error ? "error" : ""}`}
            initial={{ y: 15, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 10, opacity: 0 }}
          >
            <span className="toast-icon">
              {w.toast.error ? <HelpCircle size={15} /> : <Check size={14} />}
            </span>
            <span>{w.toast.message}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => w.setToast(null)}
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {menu && (
        <div
          className="context-menu"
          data-menu-root
          style={{ left: menu.x, top: menu.y }}
          role="menu"
        >
          {menu.type === "project" ? (
            <>
              <span className="menu-caption">THIS LITTLE WORLD</span>
              <button
                role="menuitem"
                onClick={() => menuAction(() => setDialog("rename"))}
              >
                <FilePlus2 size={15} />
                Rename map
              </button>
              <button
                role="menuitem"
                onClick={() => menuAction(w.duplicateMap)}
              >
                <Copy size={15} />
                Make a copy
              </button>
              <button
                role="menuitem"
                onClick={() => menuAction(() => w.favorite(w.activeId))}
              >
                <Star size={15} />
                {w.project.favorite ? "Remove favorite" : "Add to favorites"}
              </button>
              <div className="menu-divider" />
              <button
                role="menuitem"
                onClick={() => menuAction(() => w.backup())}
              >
                <HardDrive size={15} />
                Back up now
              </button>
              <button
                role="menuitem"
                onClick={() => menuAction(() => setDialog("export"))}
              >
                <Download size={15} />
                Export map
              </button>
              <div className="menu-divider" />
              <button
                role="menuitem"
                className="danger-text"
                onClick={() => menuAction(() => setDialog("delete-project"))}
              >
                <Trash2 size={15} />
                Delete map
              </button>
            </>
          ) : menu.type === "node" ? (
            <>
              {w.node && (w.node.type === "media" || w.node.type === "link") ? (
                <>
                  <button
                    role="menuitem"
                    onClick={() => menuAction(() => w.node && openItem(w.node))}
                  >
                    <Maximize size={15} />
                    {w.node.type === "link" ? "Open here" : "Open"}
                    <kbd>Double-click</kbd>
                  </button>
                  {w.node.data.link && (
                    <>
                      <button
                        role="menuitem"
                        onClick={() =>
                          menuAction(() => {
                            const url = w.node?.data.link?.url;
                            if (url) openExternal(url);
                          })
                        }
                      >
                        <ExternalLink size={15} />
                        Open in new tab
                      </button>
                      <button
                        role="menuitem"
                        onClick={() =>
                          menuAction(() => {
                            const url = w.node?.data.link?.url;
                            if (url)
                              void navigator.clipboard
                                ?.writeText(url)
                                .then(() => w.notify("Link copied."))
                                .catch(() => undefined);
                          })
                        }
                      >
                        <Link2 size={15} />
                        Copy link address
                      </button>
                    </>
                  )}
                </>
              ) : (
                <button
                  role="menuitem"
                  onClick={() => menuAction(() => w.nodeId && drill(w.nodeId))}
                >
                  <CornerDownRight size={15} />
                  Open inside<kbd>Double-click</kbd>
                </button>
              )}
              <button role="menuitem" onClick={() => menuAction(w.duplicate)}>
                <Copy size={15} />
                Duplicate<kbd>Ctrl D</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() => menuAction(() => w.copy())}
              >
                <Copy size={15} />
                Copy<kbd>Ctrl C</kbd>
              </button>
              <div className="menu-divider" />
              <button
                role="menuitem"
                className="danger-text"
                onClick={() => menuAction(w.remove)}
              >
                <Trash2 size={15} />
                {w.node && w.node.type !== "idea" ? "Delete" : "Delete idea"}
                <kbd>Del</kbd>
              </button>
            </>
          ) : menu.type === "edge" ? (
            <>
              <button
                role="menuitem"
                onClick={() =>
                  menuAction(() => {
                    if (w.edge)
                      w.updateEdge({
                        source: w.edge.target,
                        target: w.edge.source,
                        sourceHandle: w.edge.targetHandle || "left",
                        targetHandle: w.edge.sourceHandle || "right",
                      });
                  })
                }
              >
                <ArrowRight size={15} />
                Reverse connection
              </button>
              <button
                role="menuitem"
                className="danger-text"
                onClick={() => menuAction(w.remove)}
              >
                <Trash2 size={15} />
                Delete connection
              </button>
            </>
          ) : (
            <>
              <button
                role="menuitem"
                onClick={() => menuAction(() => add(false, menu.position))}
              >
                <SquarePlus size={15} />
                New idea here<kbd>A</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() => menuAction(() => add(true, menu.position))}
              >
                <StickyNote size={15} />
                New sticky note<kbd>S</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() =>
                  menuAction(() => setLinkDialog({ at: menu.position }))
                }
              >
                <Globe size={15} />
                Add a link here<kbd>L</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() =>
                  menuAction(() => pickFiles(menu.position ?? null))
                }
              >
                <FileUp size={15} />
                Add files here<kbd>U</kbd>
              </button>
              <div className="menu-divider" />
              <button
                role="menuitem"
                disabled={!w.clipboard.current}
                onClick={() => menuAction(() => w.paste(menu.position))}
              >
                <Copy size={15} />
                Paste<kbd>Ctrl V</kbd>
              </button>
              <button role="menuitem" onClick={() => menuAction(w.fit)}>
                <Maximize size={15} />
                Fit to view<kbd>F</kbd>
              </button>
              <button
                role="menuitem"
                onClick={() =>
                  menuAction(() =>
                    w.setSettings((s) => ({ ...s, grid: !s.grid })),
                  )
                }
              >
                <Grid2X2 size={15} />
                {w.settings.grid ? "Hide" : "Show"} dot grid
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
