import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkerType, useReactFlow, type Connection } from "@xyflow/react";
import {
  BACKUP_KEY,
  STORAGE_KEY,
  cleanGraph,
  createProject,
  downloadFile,
  getGraph,
  idea,
  loadWorkspace,
  markdownExport,
  markdownImport,
  mediaKind,
  mediaNode,
  freeSpot,
  linkNode,
  parseProject,
  relation,
  relationDefaults,
  uid,
  updateGraph,
  parseWorkspaceDoc,
  type Attachment,
  type Graph,
  type Idea,
  type IdeaData,
  type Project,
  type Relation,
  type ShapeName,
} from "./model";
import type { Backup } from "./components/Dialogs";
import {
  collectGarbage,
  embedFiles,
  measureMedia,
  putBlob,
  storeEmbedded,
} from "./blobs";
import type { Media } from "./model";
import { desktopBridge } from "./desktop";
import {
  fetchLinkMeta,
  linkSize,
  linkTitle,
  normalizeUrl,
  parseLink,
  playsInline,
} from "./links";

const MAX_FILE_BYTES = 200 * 1024 * 1024;

function initialize() {
  const workspace = loadWorkspace();
  if (location.hash.startsWith("#map=")) {
    try {
      const bytes = Uint8Array.from(
        atob(decodeURIComponent(location.hash.slice(5))),
        (c) => c.charCodeAt(0),
      );
      const project = parseProject(JSON.parse(new TextDecoder().decode(bytes)));
      project.name += " (shared)";
      workspace.projects.push(project);
      workspace.activeId = project.id;
    } catch {
      /* Invalid links must not block access to local maps. */
    }
  }
  return workspace;
}

export const FIT_OPTIONS = {
  padding: { top: "86px", bottom: "112px", left: "4%", right: "4%" },
  maxZoom: 1.16,
  minZoom: 0.2,
} as const;

export function useWorkspace() {
  const [initial] = useState(initialize);
  const [projects, setProjects] = useState(initial.projects);
  const projectsRef = useRef(projects);
  const [activeId, setActiveId] = useState(initial.activeId);
  const [settings, setSettings] = useState(initial.settings);
  const [path, setPath] = useState<string[]>([]);
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [inspector, setInspector] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">(
    "saved",
  );
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const [backups, setBackups] = useState<Backup[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(BACKUP_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  });
  const [, refreshHistory] = useState(0);
  const history = useRef<{
    past: Graph[];
    future: Graph[];
    time: number;
    soft: boolean;
  }>({ past: [], future: [], time: 0, soft: false });
  const clipboard = useRef<Graph | null>(null);
  const pasteOffset = useRef(0);
  /** The last in-app copy, mirrored to the system clipboard so a paste can tell which copy is newer. */
  const copyState = useRef({ text: "", at: 0, synced: false, pending: false });
  /** Last moment something else may have changed the system clipboard (another app, or text copied here). */
  const foreignAt = useRef(0);
  useEffect(() => {
    // Ctrl+C with nothing selected: enabling the browser's copy command lets us write the clipboard
    // through the copy event, which works even where clipboard permissions are blocked (e.g. iframes).
    const onBeforeCopy = (e: Event) => {
      if (copyState.current.pending) e.preventDefault();
    };
    const onCopy = (e: ClipboardEvent) => {
      const s = copyState.current;
      if (s.pending && e.clipboardData) {
        e.clipboardData.setData("text/plain", s.text);
        e.preventDefault();
        s.pending = false;
        s.synced = true;
      } else foreignAt.current = Date.now();
    };
    const onForeign = () => {
      foreignAt.current = Date.now();
    };
    window.addEventListener("beforecopy", onBeforeCopy);
    window.addEventListener("copy", onCopy);
    window.addEventListener("cut", onForeign);
    window.addEventListener("blur", onForeign);
    return () => {
      window.removeEventListener("beforecopy", onBeforeCopy);
      window.removeEventListener("copy", onCopy);
      window.removeEventListener("cut", onForeign);
      window.removeEventListener("blur", onForeign);
    };
  }, []);
  const lastSaved = useRef("");
  const flow = useReactFlow<Idea, Relation>();
  /** Once new items have rendered, pans (keeping the zoom) so they are fully on screen. */
  const revealNodes = (ids: string[]) => {
    setTimeout(() => {
      const el = document.querySelector(".react-flow");
      const nodes = ids
        .map((id) => flow.getNode(id))
        .filter((n): n is Idea => !!n);
      if (!el || !nodes.length) return;
      const w = (n: Idea) => n.measured?.width ?? n.data.media?.w ?? 240;
      const h = (n: Idea) => n.measured?.height ?? n.data.media?.h ?? 170;
      const x1 = Math.min(...nodes.map((n) => n.position.x));
      const y1 = Math.min(...nodes.map((n) => n.position.y));
      const x2 = Math.max(...nodes.map((n) => n.position.x + w(n)));
      const y2 = Math.max(...nodes.map((n) => n.position.y + h(n)));
      const rect = el.getBoundingClientRect();
      const vp = flow.getViewport();
      const margin = 48 / vp.zoom;
      const left = -vp.x / vp.zoom;
      const top = -vp.y / vp.zoom;
      const inside =
        x1 >= left + margin &&
        y1 >= top + 80 / vp.zoom &&
        x2 <= left + rect.width / vp.zoom - margin &&
        y2 <= top + (rect.height - 100) / vp.zoom;
      if (!inside)
        void flow.setCenter((x1 + x2) / 2, (y1 + y2) / 2, {
          zoom: vp.zoom,
          duration: 420,
        });
    }, 120);
  };
  const project = projects.find((p) => p.id === activeId) || projects[0];
  const graph = getGraph(project.graph, path);
  const node = graph.nodes.find((n) => n.id === nodeId);
  const edge = graph.edges.find((e) => e.id === edgeId);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );

  /* ---------- Where the work is kept: a folder on disk (desktop app) or browser storage ---------- */
  const [storageDir, setStorageDir] = useState<string | null>(null);
  // In the desktop app, saving waits until the existing files have been read,
  // so an empty workspace can never overwrite them.
  const [storageReady, setStorageReady] = useState(
    () => !desktopBridge()?.storage,
  );
  const persistWorkspace = useCallback(
    (json: string): Promise<boolean> | boolean => {
      const storage = desktopBridge()?.storage;
      if (storage) return storage.write("workspace.json", json);
      try {
        localStorage.setItem(STORAGE_KEY, json);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );
  const persistBackups = useCallback(
    (json: string): Promise<boolean> | boolean => {
      const storage = desktopBridge()?.storage;
      if (storage) return storage.write("backups.json", json);
      try {
        localStorage.setItem(BACKUP_KEY, json);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  const replaceProjects = useCallback(
    (update: Project[] | ((previous: Project[]) => Project[])) => {
      const next =
        typeof update === "function" ? update(projectsRef.current) : update;
      projectsRef.current = next;
      setProjects(next);
    },
    [],
  );
  // Load the saved work from the chosen storage folder (desktop app only).
  useEffect(() => {
    const storage = desktopBridge()?.storage;
    if (!storage) return;
    let cancelled = false;
    void (async () => {
      try {
        const [dir, doc, savedBackups] = await Promise.all([
          storage.getDir(),
          storage.read("workspace.json"),
          storage.read("backups.json"),
        ]);
        if (cancelled) return;
        setStorageDir(dir);
        if (doc !== null) {
          const parsed = parseWorkspaceDoc(JSON.parse(doc));
          if (!parsed) throw new Error("Invalid workspace");
          replaceProjects(parsed.projects);
          setActiveId(parsed.activeId);
          setSettings(parsed.settings);
        }
        if (savedBackups !== null) {
          const list = JSON.parse(savedBackups);
          if (!Array.isArray(list)) throw new Error("Invalid backups");
          setBackups(list);
        }
      } catch {
        if (!cancelled) {
          setSaveState("error");
          notify("Could not load storage. Saving is paused to protect your files.", true);
        }
        return;
      }
      if (!cancelled) setStorageReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [replaceProjects, notify]);
  const snapshot = useCallback(
    (soft = false) => {
      const root = projectsRef.current.find((p) => p.id === activeId)?.graph;
      if (!root) return;
      const h = history.current;
      if (!(soft && h.soft && Date.now() - h.time < 700))
        h.past = [...h.past.slice(-79), root];
      h.future = [];
      h.time = Date.now();
      h.soft = soft;
      refreshHistory((v) => v + 1);
    },
    [activeId],
  );
  const commit = useCallback(
    (update: (graph: Graph) => Graph, record = true, soft = false) => {
      if (record) snapshot(soft);
      replaceProjects((previous) =>
        previous.map((p) =>
          p.id === activeId
            ? {
                ...p,
                graph: updateGraph(p.graph, path, update),
                updatedAt: record ? Date.now() : p.updatedAt,
              }
            : p,
        ),
      );
    },
    [activeId, path, replaceProjects, snapshot],
  );

  const serialized = useMemo(
    () =>
      JSON.stringify({
        version: 1,
        projects: projects.map((p) => ({ ...p, graph: cleanGraph(p.graph) })),
        activeId,
        settings,
      }),
    [projects, activeId, settings],
  );
  useEffect(() => {
    if (!storageReady || serialized === lastSaved.current) return;
    setSaveState("saving");
    const timer = setTimeout(() => {
      void Promise.resolve(persistWorkspace(serialized)).then((ok) => {
        if (ok) {
          lastSaved.current = serialized;
          setSaveState("saved");
        } else {
          setSaveState("error");
          notify("Saving failed. Export your map to keep a safe copy.", true);
        }
      });
    }, settings.autosave);
    return () => clearTimeout(timer);
  }, [serialized, settings.autosave, notify, storageReady, persistWorkspace]);
  useEffect(() => {
    const save = () => {
      if (!storageReady) return;
      void Promise.resolve(persistWorkspace(serialized)).catch(
        () => undefined,
      );
    };
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [serialized, storageReady, persistWorkspace]);
  useEffect(() => {
    document.title = `${project.name} | IdeaMap`;
  }, [project.name]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (location.hash.startsWith("#map=")) {
      window.history.replaceState(
        null,
        "",
        location.pathname + location.search,
      );
      notify(
        initial.projects.some((p) => p.name.endsWith("(shared)"))
          ? "A fresh copy of this shared map is now yours."
          : "This link could not be opened. Your workspace is safe.",
      );
    }
  }, [initial, notify]);

  const saveNow = useCallback(() => {
    if (!storageReady) return notify("Storage unavailable. Export a copy instead.", true);
    void Promise.resolve(persistWorkspace(serialized)).then((ok) => {
      if (ok) {
        lastSaved.current = serialized;
        setSaveState("saved");
        notify("Every idea, saved on this device.");
      } else {
        setSaveState("error");
        notify("Saving failed. Export a copy to keep your map safe.", true);
      }
    });
  }, [serialized, notify, persistWorkspace, storageReady]);
  const fit = useCallback(() => {
    void flow.fitView({
      ...FIT_OPTIONS,
      duration: 420,
    });
  }, [flow]);
  const clear = useCallback(() => {
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
    commit(
      (g) => ({
        ...g,
        nodes: g.nodes.map((n) => ({ ...n, selected: false })),
        edges: g.edges.map((e) => ({ ...e, selected: false })),
      }),
      false,
    );
  }, [commit]);
  const selectNode = (id: string, center = false) => {
    setNodeId(id);
    setEdgeId(null);
    setInspector(true);
    commit(
      (g) => ({
        ...g,
        nodes: g.nodes.map((n) => ({ ...n, selected: n.id === id })),
        edges: g.edges.map((e) => ({ ...e, selected: false })),
      }),
      false,
    );
    const target = graph.nodes.find((n) => n.id === id);
    if (center && target)
      setTimeout(() => {
        void flow.setCenter(target.position.x + 110, target.position.y + 65, {
          zoom: 1,
          duration: 380,
        });
      }, 80);
  };
  const selectEdge = (id: string) => {
    setNodeId(null);
    setEdgeId(id);
    setInspector(true);
    commit(
      (g) => ({
        ...g,
        nodes: g.nodes.map((n) => ({ ...n, selected: false })),
        edges: g.edges.map((e) => ({ ...e, selected: e.id === id })),
      }),
      false,
    );
  };
  const openMap = useCallback((id: string) => {
    setActiveId(id);
    setPath([]);
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
    history.current = { past: [], future: [], time: 0, soft: false };
    refreshHistory((v) => v + 1);
  }, []);
  const drill = (id: string) => {
    const target = graph.nodes.find((n) => n.id === id);
    if (!target) return;
    if (!target.data.children)
      commit((g) => ({
        ...g,
        nodes: g.nodes.map((n) =>
          n.id === id
            ? { ...n, data: { ...n.data, children: { nodes: [], edges: [] } } }
            : n,
        ),
      }));
    setPath((p) => [...p, id]);
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
  };
  const goUp = (level: number) => {
    setPath(path.slice(0, level));
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
  };
  const trail = useMemo(() => {
    let g = project.graph;
    return path.map((id) => {
      const n = g.nodes.find((n) => n.id === id);
      if (n?.data.children) g = n.data.children;
      return { id, label: n?.data.label || "Nested map" };
    });
  }, [project.graph, path]);

  const add = (note = false, at?: { x: number; y: number }, shape: ShapeName = "rounded") => {
    const bounds = document
      .querySelector(".canvas-shell")
      ?.getBoundingClientRect();
    const center =
      at ||
      flow.screenToFlowPosition({
        x: (bounds?.left || 0) + (bounds?.width || 800) / 2,
        y: (bounds?.top || 0) + (bounds?.height || 600) / 2,
      });
    const width = shape === "diamond" ? 260 : shape === "rounded" ? 178 : 220;
    const height = shape === "diamond" ? 190 : 128;
    const x = center.x - width / 2;
    const y = center.y - height / 2;
    const spot = at ? { x, y } : freeSpot(graph.nodes, x, y, width, height);
    const n = idea(
      uid(),
      note ? "A little thought..." : "A new idea",
      spot.x,
      spot.y,
      {
        color: note ? "peach" : "lavender",
        kind: note ? "note" : "idea",
        appearance: note ? "sticky" : "soft",
        shape,
        icon: note ? "pin" : shape === "rounded" ? "sparkles" : "none",
      },
    );
    n.selected = true;
    commit((g) => ({
      ...g,
      nodes: [...g.nodes.map((n) => ({ ...n, selected: false })), n],
      edges: g.edges.map((e) => ({ ...e, selected: false })),
    }));
    setNodeId(n.id);
    setEdgeId(null);
    setInspector(true);
    if (!at) revealNodes([n.id]);
    setTimeout(() => {
      const input = document.getElementById(
        "idea-title",
      ) as HTMLInputElement | null;
      input?.focus();
      input?.select();
    }, 100);
  };
  const updateNode = (data: Partial<IdeaData>) =>
    commit(
      (g) => ({
        ...g,
        nodes: g.nodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n,
        ),
      }),
      true,
      true,
    );
  const updateEdge = (updates: Partial<Relation>) =>
    commit(
      (g) => ({
        ...g,
        edges: g.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const next = { ...e, ...updates };
          if (updates.data?.kind && updates.data.kind !== e.data?.kind) {
            const defaults = relationDefaults(updates.data.kind);
            next.data = {
              ...next.data!,
              direction: defaults.direction,
              lineStyle: defaults.lineStyle,
            };
            next.style = {
              ...next.style,
              stroke: defaults.color,
              strokeWidth: defaults.width,
              strokeDasharray:
                defaults.lineStyle === "dashed"
                  ? "6 5"
                  : defaults.lineStyle === "dotted"
                    ? "2 5"
                    : defaults.lineStyle === "dash-dot"
                      ? "9 4 2 4"
                      : undefined,
            };
          }
          const direction = next.data?.direction;
          const color = String(next.style?.stroke || "#bcbfb4");
          next.markerEnd =
            direction === "forward" || direction === "both"
              ? { type: MarkerType.ArrowClosed, color }
              : undefined;
          next.markerStart =
            direction === "backward" || direction === "both"
              ? { type: MarkerType.ArrowClosed, color }
              : undefined;
          return next;
        }),
      }),
      true,
      true,
    );
  const connect = (connection: Connection) => {
    if (connection.source === connection.target) return;
    if (
      graph.edges.some(
        (e) => e.source === connection.source && e.target === connection.target,
      )
    ) {
      notify("These ideas are already connected.");
      return;
    }
    const e = {
      ...relation(connection.source, connection.target),
      sourceHandle: connection.sourceHandle || "right",
      targetHandle: connection.targetHandle || "left",
    };
    commit((g) => ({ ...g, edges: [...g.edges, e] }));
    notify("A new connection. A new possibility.");
  };
  const remove = () => {
    const ids = new Set(
      graph.nodes.filter((n) => n.selected || n.id === nodeId).map((n) => n.id),
    );
    if (!ids.size && !edgeId && !graph.edges.some((e) => e.selected)) return;
    commit((g) => ({
      ...g,
      nodes: g.nodes.filter((n) => !ids.has(n.id)),
      edges: g.edges.filter(
        (e) =>
          e.id !== edgeId &&
          !e.selected &&
          !ids.has(e.source) &&
          !ids.has(e.target),
      ),
    }));
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
    notify(
      ids.size ? "Idea removed. Undo is always here." : "Connection removed.",
    );
  };
  const undo = (redo = false) => {
    const h = history.current;
    const source = redo ? h.future : h.past;
    const current = projectsRef.current.find((p) => p.id === activeId)?.graph;
    if (!source.length || !current) return;
    const next = source[source.length - 1];
    if (redo) {
      h.future = h.future.slice(0, -1);
      h.past = [...h.past, current];
    } else {
      h.past = h.past.slice(0, -1);
      h.future = [...h.future, current];
    }
    h.soft = false;
    replaceProjects((prev) =>
      prev.map((p) =>
        p.id === activeId ? { ...p, graph: next, updatedAt: Date.now() } : p,
      ),
    );
    let parent = next;
    const valid: string[] = [];
    for (const id of path) {
      const child = parent.nodes.find((n) => n.id === id)?.data.children;
      if (!child) break;
      valid.push(id);
      parent = child;
    }
    if (valid.length !== path.length) setPath(valid);
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
    refreshHistory((v) => v + 1);
    notify(redo ? "Change redone." : "One step back. All good.");
  };
  const copy = (show = true) => {
    const nodes = graph.nodes.filter((n) => n.selected || n.id === nodeId);
    if (!nodes.length) {
      if (show) notify("Select an idea to copy first.");
      return false;
    }
    const ids = new Set(nodes.map((n) => n.id));
    clipboard.current = structuredClone({
      nodes,
      edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
    });
    pasteOffset.current = 0;
    // Mirror the copy on the system clipboard so a later paste can tell it is the newest copy.
    const text = nodes.map((n) => n.data.link?.url ?? n.data.label).join("\n");
    const state = { text, at: Date.now(), synced: false, pending: true };
    copyState.current = state;
    setTimeout(() => {
      state.pending = false;
    }, 250);
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        state.synced = true;
      })
      .catch(() => undefined);
    if (show)
      notify(
        `${nodes.length === 1 ? "Idea" : `${nodes.length} ideas`} copied.`,
      );
    return true;
  };
  /** On paste: should items copied in the app win over what is on the system clipboard? */
  const preferInternal = (text: string) => {
    if (!clipboard.current?.nodes.length) return false;
    const s = copyState.current;
    if (s.text && text.trim() === s.text.trim()) return true;
    return !s.synced && s.at > foreignAt.current;
  };
  const paste = (at?: { x: number; y: number }) => {
    if (!clipboard.current?.nodes.length) {
      notify("Copy an idea first, then make it your own.");
      return;
    }
    const copied = structuredClone(clipboard.current);
    pasteOffset.current += 36;
    const minX = Math.min(...copied.nodes.map((n) => n.position.x));
    const minY = Math.min(...copied.nodes.map((n) => n.position.y));
    const map: Record<string, string> = {};
    const nodes = copied.nodes.map((n) => {
      const id = uid();
      map[n.id] = id;
      return {
        ...n,
        id,
        selected: true,
        position: {
          x: n.position.x + (at ? at.x - minX : pasteOffset.current),
          y: n.position.y + (at ? at.y - minY : pasteOffset.current),
        },
      };
    });
    const edges = copied.edges.map((e) => ({
      ...e,
      id: uid(),
      source: map[e.source],
      target: map[e.target],
      selected: false,
    }));
    commit((g) => ({
      ...g,
      nodes: [...g.nodes.map((n) => ({ ...n, selected: false })), ...nodes],
      edges: [...g.edges, ...edges],
    }));
    setNodeId(nodes.length === 1 ? nodes[0].id : null);
    setEdgeId(null);
    setInspector(nodes.length === 1);
    notify("A fresh copy, ready for a new direction.");
  };
  const duplicate = () => {
    if (copy(false)) paste();
  };
  const create = (name: string, template: string, description = "") => {
    const p = createProject(name, template, description);
    replaceProjects((prev) => [...prev, p]);
    openMap(p.id);
    notify("A fresh canvas. See where it takes you.");
  };
  const favorite = (id: string) =>
    replaceProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p)),
    );
  const rename = (name: string, description: string) => {
    replaceProjects((prev) =>
      prev.map((p) =>
        p.id === activeId
          ? { ...p, name, description, updatedAt: Date.now() }
          : p,
      ),
    );
    notify("A new name. The same good ideas.");
  };
  const duplicateMap = () => {
    const p = {
      ...structuredClone(project),
      id: uid(),
      name: `${project.name} copy`,
      updatedAt: Date.now(),
      favorite: false,
    };
    replaceProjects((prev) => [...prev, p]);
    openMap(p.id);
    notify("A fresh copy of your map is ready.");
  };
  const deleteMap = () => {
    let remaining = projectsRef.current.filter((p) => p.id !== activeId);
    if (!remaining.length) remaining = [createProject("A fresh start")];
    replaceProjects(remaining);
    openMap(remaining[0].id);
    notify("Map deleted. Your other ideas are right here.");
  };
  const exportMap = async (format: string) => {
    const name = project.name.replace(/[\\/:*?"<>|]/g, "-");
    if (format === "json") {
      // Files are embedded so the exported document opens correctly on any computer.
      const graph = await embedFiles(cleanGraph(project.graph));
      downloadFile(
        `${name}.ideamap.json`,
        JSON.stringify({ ...project, graph }, null, 2),
        "application/json",
      );
    } else {
      downloadFile(`${name}.md`, markdownExport(project), "text/markdown");
    }
    notify("Your ideas are ready to go. Download started.");
  };
  const importFile = async (file?: File) => {
    if (!file) return false;
    if (file.size > 20 * 1024 * 1024) {
      notify("Please choose a map smaller than 20 MB.", true);
      return false;
    }
    try {
      const text = await file.text();
      let imported: Project[];
      if (/\.(md|markdown)$/i.test(file.name)) {
        const p = createProject(file.name.replace(/\.(md|markdown)$/i, ""));
        p.graph = markdownImport(text);
        imported = [p];
      } else {
        const raw = JSON.parse(text);
        imported = Array.isArray(raw.projects)
          ? raw.projects.map((p: unknown) => parseProject(p))
          : [parseProject(raw, file.name.replace(/\.json$/i, ""))];
      }
      imported = await Promise.all(
        imported.map(async (p) => ({
          ...p,
          graph: await storeEmbedded(p.graph),
        })),
      );
      if (!imported.length)
        throw new Error("This workspace does not contain any maps.");
      replaceProjects((prev) => [...prev, ...imported]);
      openMap(imported[0].id);
      notify(
        imported.length === 1
          ? "Your map has a new home."
          : `${imported.length} maps imported.`,
      );
      return true;
    } catch (error) {
      notify(
        error instanceof SyntaxError
          ? "This file is not valid JSON. Try an IdeaMap or Markdown file."
          : (error as Error).message || "This map could not be imported.",
        true,
      );
      return false;
    }
  };
  /** Stores files locally, then attaches them to an idea or places them on the canvas. */
  const ingest = async (
    files: File[],
    target: {
      at?: { x: number; y: number };
      nodeId?: string;
      link?: boolean;
      exact?: boolean;
    } = {},
  ) => {
    const valid = files.filter((f) => f.size <= MAX_FILE_BYTES);
    if (valid.length < files.length)
      notify("Files over 200 MB were skipped.", true);
    const stored: Media[] = [];
    for (const file of valid) {
      const key = uid();
      const kind = mediaKind(file.type, file.name);
      try {
        await putBlob(key, file);
      } catch {
        notify(
          "The files could not be stored. Check the storage folder and try again.",
          true,
        );
        break;
      }
      const dims = await measureMedia(file, kind);
      stored.push({
        key,
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        kind,
        ...dims,
      });
    }
    if (!stored.length) return;
    const targetId = target.nodeId;
    const targetNode = targetId
      ? graph.nodes.find((n) => n.id === targetId && n.type === "idea")
      : undefined;
    if (targetNode && !target.link) {
      const attachments: Attachment[] = stored.map(
        ({ key, name, type, size, kind }) => ({
          id: uid(),
          key,
          name,
          type,
          size,
          kind,
        }),
      );
      commit((g) => ({
        ...g,
        nodes: g.nodes.map((n) =>
          n.id === targetId
            ? {
                ...n,
                data: {
                  ...n.data,
                  attachments: [...n.data.attachments, ...attachments],
                },
              }
            : n,
        ),
      }));
      notify(
        attachments.length === 1
          ? "Attached to your idea."
          : `${attachments.length} files attached to your idea.`,
      );
    } else {
      // Beside the idea (connected) or at the drop/paste point, moved down past anything in the way.
      // Placement runs inside the update, so items added a moment apart never stack.
      const base = target.at ?? { x: 0, y: 0 };
      const drafts = stored.map((m) => mediaNode(m, base.x, base.y));
      commit((g) => {
        const anchor = targetId
          ? g.nodes.find((n) => n.id === targetId && n.type === "idea")
          : undefined;
        const placed: Idea[] = [...g.nodes];
        const items = drafts.map((draft, i) => {
          const w = draft.data.media?.w ?? 240;
          const h = draft.data.media?.h ?? 170;
          const position = anchor
            ? freeSpot(
                placed,
                anchor.position.x + (anchor.measured?.width ?? 240) + 90,
                anchor.position.y,
                w,
                h,
              )
            : target.exact
              ? { x: base.x + i * 28, y: base.y + i * 28 }
              : freeSpot(placed, base.x, base.y, w, h);
          placed.push({
            ...draft,
            position,
            measured: { width: w, height: h },
          });
          return { ...draft, position, selected: true };
        });
        return {
          ...g,
          nodes: [...g.nodes.map((n) => ({ ...n, selected: false })), ...items],
          edges: [
            ...g.edges.map((e) => ({ ...e, selected: false })),
            ...(anchor
              ? items.map((item) => relation(anchor.id, item.id))
              : []),
          ],
        };
      });
      const items = drafts;
      revealNodes(drafts.map((d) => d.id));
      setNodeId(null);
      setEdgeId(null);
      setInspector(false);
      notify(
        items.length === 1
          ? "Added to your canvas."
          : `${items.length} files added to your canvas.`,
      );
    }
  };
  const attach = (files: FileList | null) => {
    if (!files?.length || !nodeId) return;
    return ingest(Array.from(files), { nodeId });
  };
  /** Adds a web link card: beside an idea (and connected to it), or centred on `at`. */
  const addLink = (
    raw: string,
    target: {
      at?: { x: number; y: number };
      nodeId?: string;
      exact?: boolean;
    } = {},
    title = "",
  ) => {
    const url = normalizeUrl(raw, true);
    if (!url) {
      notify("That doesn't look like a web link.", true);
      return false;
    }
    const info = parseLink(url);
    const size = linkSize(info);
    const height = size.h + 56;
    const at = target.at ?? { x: 0, y: 0 };
    const typed = title.trim();
    const node = linkNode(
      { url, title: typed || undefined },
      typed || linkTitle(info),
      at.x,
      at.y,
    );
    // Placement runs inside the update, so it always sees items added a moment earlier.
    commit((g) => {
      const anchor = target.nodeId
        ? g.nodes.find((n) => n.id === target.nodeId && n.type === "idea")
        : undefined;
      const position = anchor
        ? freeSpot(
            g.nodes,
            anchor.position.x + (anchor.measured?.width ?? 240) + 90,
            anchor.position.y,
            size.w,
            height,
          )
        : target.exact
          ? { x: at.x - size.w / 2, y: at.y - height / 2 }
          : freeSpot(
              g.nodes,
              at.x - size.w / 2,
              at.y - height / 2,
              size.w,
              height,
            );
      return {
        ...g,
        nodes: [
          ...g.nodes.map((n) => ({ ...n, selected: false })),
          { ...node, position, selected: true },
        ],
        edges: [
          ...g.edges.map((e) => ({ ...e, selected: false })),
          ...(anchor ? [relation(anchor.id, node.id)] : []),
        ],
      };
    });
    revealNodes([node.id]);
    setNodeId(node.id);
    setEdgeId(null);
    setInspector(false);
    notify(
      playsInline(info) || info.pending
        ? `${info.provider} added. Press play to watch it right here.`
        : "Link added to your map.",
    );
    // Fetch the real title and thumbnail in the background when the service allows it.
    void fetchLinkMeta(info).then((meta) => {
      if (!meta.title && !meta.thumb && !meta.embedId && !meta.author) return;
      commit(
        (g) => ({
          ...g,
          nodes: g.nodes.map((n) =>
            n.id === node.id && n.data.link
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    label: n.data.link.title || meta.title || n.data.label,
                    link: {
                      ...n.data.link,
                      thumb: meta.thumb ?? n.data.link.thumb,
                      author: meta.author ?? n.data.link.author,
                      embedId: meta.embedId ?? n.data.link.embedId,
                    },
                  },
                }
              : n,
          ),
        }),
        false,
      );
    });
    return true;
  };
  const backup = useCallback(
    (quiet = false) => {
      if (!storageReady) return;
      const current = projectsRef.current.find((p) => p.id === activeId);
      if (!current) return;
      const item: Backup = {
        id: uid(),
        name: current.name,
        createdAt: Date.now(),
        project: { ...current, graph: cleanGraph(current.graph) },
      };
      const next = [item, ...backups].slice(0, 12);
      void Promise.resolve(persistBackups(JSON.stringify(next))).then((ok) => {
        if (ok) {
          setBackups(next);
          if (!quiet) notify("Backed up. A little peace of mind.");
        } else if (!quiet) {
          notify("Saving the backup failed. Export your map instead.", true);
        }
      });
    },
    [activeId, backups, notify, persistBackups, storageReady],
  );
  useEffect(() => {
    const timer = setInterval(() => backup(true), 120000);
    return () => clearInterval(timer);
  }, [backup]);
  const restore = (item: Backup) => {
    backup(true);
    snapshot();
    replaceProjects((prev) =>
      prev.map((p) =>
        p.id === activeId
          ? { ...item.project, id: activeId, updatedAt: Date.now() }
          : p,
      ),
    );
    setPath([]);
    setNodeId(null);
    setEdgeId(null);
    setInspector(false);
    setTimeout(fit, 100);
    notify("Restored. Your previous version was backed up, too.");
  };
  // Remove files that no map or backup uses any more (runs once per session).
  useEffect(() => {
    if (!storageReady) return;
    collectGarbage([
      ...projectsRef.current,
      ...backups.map((b) => b.project),
    ]).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageReady]);
  const exportWorkspace = () => {
    downloadFile("My workspace.ideamap.json", serialized, "application/json");
    notify("Your whole workspace, ready to keep.");
  };
  /** Lets the user pick the folder where maps, backups and files are kept. */
  const chooseStorageDir = useCallback(async () => {
    const storage = desktopBridge()?.storage;
    if (!storage) return null;
    const result = await storage.chooseDir();
    if (result.ok && result.directory) {
      setStorageDir(result.directory);
      // Write the current work straight into the new place.
      lastSaved.current = "";
      void Promise.resolve(persistWorkspace(serialized)).catch(
        () => undefined,
      );
      notify(`Your workspace now lives in ${result.directory}.`);
      return result.directory;
    }
    if (result.error) notify(result.error, true);
    return null;
  }, [notify, persistWorkspace, serialized]);
  return {
    projects,
    project,
    graph,
    activeId,
    settings,
    setSettings,
    path,
    setPath,
    trail,
    nodeId,
    setNodeId,
    edgeId,
    setEdgeId,
    node,
    edge,
    inspector,
    setInspector,
    saveState,
    toast,
    setToast,
    notify,
    backups,
    history,
    clipboard,
    flow,
    replaceProjects,
    snapshot,
    commit,
    saveNow,
    fit,
    clear,
    selectNode,
    selectEdge,
    openMap,
    drill,
    goUp,
    add,
    updateNode,
    updateEdge,
    connect,
    remove,
    undo,
    copy,
    paste,
    duplicate,
    create,
    favorite,
    rename,
    duplicateMap,
    deleteMap,
    exportMap,
    importFile,
    attach,
    ingest,
    addLink,
    preferInternal,
    backup,
    restore,
    exportWorkspace,
    storageDir,
    chooseStorageDir,
  };
}
