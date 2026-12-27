import { MarkerType, type Edge, type Node, type Viewport } from "@xyflow/react";
import { shapeNames, type ShapeName } from "./shapes";
export type { ShapeName } from "./shapes";

export type ColorName =
  "lavender" | "blue" | "green" | "peach" | "pink" | "neutral";
export type StyleName =
  "soft" | "minimal" | "outline" | "glass" | "neon" | "sticky";
export type MediaKind = "image" | "video" | "audio" | "doc";
/** A stored file. `key` points into IndexedDB; `url` is only used for embedded/legacy files. */
export type MediaRef = {
  name: string;
  type: string;
  size: number;
  kind?: MediaKind;
  key?: string;
  url?: string;
};
export type Attachment = MediaRef & { id: string };
/** A file placed directly on the canvas as its own item. */
export type Media = MediaRef & {
  kind: MediaKind;
  key: string;
  w?: number;
  h?: number;
};
/** A web link on the canvas. Videos and music play in place; other pages open in a new tab. */
export type LinkData = {
  url: string;
  /** Title typed by the person; otherwise the node label (fetched or generated) is shown. */
  title?: string;
  thumb?: string;
  author?: string;
  /** Video id found through oEmbed for share links that do not contain one. */
  embedId?: string;
};
export type IdeaData = {
  label: string;
  subtitle: string;
  color: ColorName;
  kind: "idea" | "root" | "note" | "media" | "link";
  media?: Media;
  link?: LinkData;
  icon: string;
  notes: string;
  tags: string[];
  shape: ShapeName;
  appearance: StyleName;
  attachments: Attachment[];
  children?: Graph;
  dimmed?: boolean;
  compact?: boolean;
  [key: string]: unknown;
};
export type Idea = Node<IdeaData, "idea" | "media" | "link">;
export type RelationData = {
  kind: string;
  direction: string;
  lineStyle: string;
  [key: string]: unknown;
};
export type Relation = Edge<RelationData>;
export type Graph = { nodes: Idea[]; edges: Relation[]; viewport?: Viewport };
export type Project = {
  id: string;
  name: string;
  description: string;
  color: ColorName;
  favorite: boolean;
  updatedAt: number;
  graph: Graph;
};
export type Settings = {
  theme: string;
  grid: boolean;
  minimap: boolean;
  snap: boolean;
  autosave: number;
};
export type Workspace = {
  projects: Project[];
  activeId: string;
  settings: Settings;
};

export const STORAGE_KEY = "ideamap.workspace.v1";
export const BACKUP_KEY = "ideamap.backups.v1";
export const COLORS: Record<
  ColorName,
  { fill: string; border: string; ink: string; dot: string; label: string }
> = {
  lavender: {
    fill: "#eee6ff",
    border: "#c7adfc",
    ink: "#7049c0",
    dot: "#ab88ee",
    label: "Lavender",
  },
  blue: {
    fill: "#dfedff",
    border: "#9ac3ff",
    ink: "#346dda",
    dot: "#76aaff",
    label: "Sky blue",
  },
  green: {
    fill: "#d9f6ea",
    border: "#82d8b4",
    ink: "#158260",
    dot: "#52c89b",
    label: "Sage green",
  },
  peach: {
    fill: "#ffead6",
    border: "#ffbc83",
    ink: "#b8591c",
    dot: "#ff9e59",
    label: "Warm peach",
  },
  pink: {
    fill: "#faeaed",
    border: "#ecc7d1",
    ink: "#ad6e81",
    dot: "#e9b3c5",
    label: "Rose pink",
  },
  neutral: {
    fill: "#f1f1ed",
    border: "#dcdcd4",
    ink: "#7f8275",
    dot: "#c9ccc1",
    label: "Stone",
  },
};
export const THEMES = [
  "Light",
  "Dark",
  "Midnight",
  "Paper",
  "Nord",
  "Dracula",
  "Monochrome",
  "Cyberpunk",
  "Icon Blue",
  "AMOLED",
];
export const DEFAULT_SETTINGS: Settings = {
  theme: "Light",
  grid: true,
  minimap: false,
  snap: false,
  autosave: 700,
};
export const uid = () =>
  globalThis.crypto?.randomUUID?.().slice(0, 12) ||
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function idea(
  id: string,
  label: string,
  x: number,
  y: number,
  data: Partial<IdeaData> = {},
): Idea {
  return {
    id,
    type: "idea",
    position: { x, y },
    data: {
      label,
      subtitle: "",
      color: "lavender",
      kind: "idea",
      icon: "sparkles",
      notes: "",
      tags: [],
      shape: "rounded",
      appearance: "soft",
      attachments: [],
      ...data,
    },
  };
}

export function isMedia(value: unknown): value is Media {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.key === "string" &&
    typeof m.name === "string" &&
    ["image", "video", "audio", "doc"].includes(String(m.kind))
  );
}

const httpUrl = (v: unknown): v is string =>
  typeof v === "string" && /^https?:\/\/[^\s]+$/i.test(v) && v.length < 4096;

export function isLinkData(value: unknown): value is LinkData {
  return (
    !!value &&
    typeof value === "object" &&
    httpUrl((value as Record<string, unknown>).url)
  );
}

/** Copies only known, safe fields from an imported link. */
export function cleanLink(value: LinkData): LinkData {
  const text = (v: unknown) =>
    typeof v === "string" && v.trim() ? v.slice(0, 300) : undefined;
  return {
    url: value.url,
    title: text(value.title),
    author: text(value.author),
    thumb: httpUrl(value.thumb) ? value.thumb : undefined,
    embedId:
      typeof value.embedId === "string" && /^\d{6,25}$/.test(value.embedId)
        ? value.embedId
        : undefined,
  };
}

export function linkNode(
  link: LinkData,
  label: string,
  x: number,
  y: number,
): Idea {
  return {
    id: uid(),
    type: "link",
    position: { x, y },
    data: {
      label,
      subtitle: "",
      color: "neutral",
      kind: "link",
      icon: "link",
      notes: "",
      tags: [],
      shape: "rectangle",
      appearance: "minimal",
      attachments: [],
      link,
    },
  };
}

/** Finds the first free spot at column `x`, starting at `y` and moving down past anything in the way. */
export function freeSpot(
  nodes: Idea[],
  x: number,
  y: number,
  w: number,
  h: number,
) {
  let top = y;
  for (let i = 0; i < 60; i++) {
    const hit = nodes.find((n) => {
      const nw = n.measured?.width ?? n.data.media?.w ?? 220;
      const nh = n.measured?.height ?? n.data.media?.h ?? 120;
      return (
        x < n.position.x + nw + 20 &&
        x + w + 20 > n.position.x &&
        top < n.position.y + nh + 20 &&
        top + h + 20 > n.position.y
      );
    });
    if (!hit) break;
    top =
      hit.position.y + (hit.measured?.height ?? hit.data.media?.h ?? 120) + 28;
  }
  return { x, y: top };
}

export function mediaKind(type: string, name = ""): MediaKind {
  if (
    type.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(name)
  )
    return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return "doc";
}

/** Display size on the canvas, keeping the file's proportions. */
export function mediaSize(
  kind: MediaKind,
  w?: number,
  h?: number,
): { w: number; h: number } {
  if (kind === "image" && w && h) {
    const width = Math.max(140, Math.min(300, w));
    return {
      w: Math.round(width),
      h: Math.round(Math.min(380, (h * width) / w)),
    };
  }
  if (kind === "video")
    return w && h
      ? { w: 300, h: Math.round(Math.min(340, (h * 300) / w)) }
      : { w: 300, h: 169 };
  if (kind === "image") return { w: 240, h: 170 };
  if (kind === "audio") return { w: 300, h: 150 };
  return { w: 250, h: 104 };
}

export function mediaNode(media: Media, x: number, y: number): Idea {
  const size = mediaSize(media.kind, media.w, media.h);
  return {
    id: uid(),
    type: "media",
    position: { x, y },
    data: {
      label: media.name,
      subtitle: "",
      color: "neutral",
      kind: "media",
      icon: "file",
      notes: "",
      tags: [],
      shape: "rectangle",
      appearance: "minimal",
      attachments: [],
      media: { ...media, ...size },
    },
  };
}

export function relation(
  source: string,
  target: string,
  label = "",
  color = "#bcbfb4",
  dashed = false,
): Relation {
  return {
    id: uid(),
    source,
    target,
    sourceHandle: "right",
    targetHandle: "left",
    type: "default",
    label,
    style: {
      stroke: color,
      strokeWidth: 1.5,
      strokeDasharray: dashed ? "5 5" : undefined,
    },
    labelStyle: { fill: "#909387", fontSize: 10, fontWeight: 450 },
    labelBgStyle: { fill: "#fafbf8", fillOpacity: 0.96 },
    labelBgPadding: [7, 4],
    labelBgBorderRadius: 4,
    data: {
      kind: "related to",
      direction: "none",
      lineStyle: dashed ? "dashed" : "solid",
    },
  };
}

export function relationDefaults(kind: string) {
  const defaults: Record<
    string,
    { color: string; width: number; direction: string; lineStyle: string }
  > = {
    "related to": {
      color: "#bcbfb4",
      width: 1.5,
      direction: "none",
      lineStyle: "solid",
    },
    supports: {
      color: "#87a779",
      width: 3,
      direction: "forward",
      lineStyle: "solid",
    },
    "depends on": {
      color: "#a6afbd",
      width: 1.8,
      direction: "forward",
      lineStyle: "dashed",
    },
    contradicts: {
      color: "#c98a89",
      width: 2,
      direction: "none",
      lineStyle: "dash-dot",
    },
    references: {
      color: "#b0a1c8",
      width: 1.8,
      direction: "forward",
      lineStyle: "dotted",
    },
    "caused by": {
      color: "#c9ab7b",
      width: 2.2,
      direction: "forward",
      lineStyle: "solid",
    },
  };
  return defaults[kind] || defaults["related to"];
}

function researchGraph(): Graph {
  return {
    nodes: [
      idea("research-question", "Get to know our people", 30, 180, {
        kind: "root",
        color: "green",
        subtitle: "Start with curiosity",
        notes: "Who are we designing for, and what matters most to them?",
      }),
      idea("research-interviews", "Have real conversations", 370, 20, {
        color: "lavender",
        icon: "users",
        notes:
          "Talk to five people. Ask open questions. Listen more than you speak.",
        tags: ["qualitative"],
      }),
      idea("research-observe", "Notice the everyday", 370, 200, {
        color: "peach",
        icon: "eye",
        notes: "Look for workarounds, friction, and small moments of delight.",
      }),
      idea("research-synthesis", "Connect the dots", 370, 380, {
        color: "blue",
        icon: "lightbulb",
        notes:
          "Group what we heard into themes. Keep evidence close to each insight.",
      }),
    ],
    edges: [
      relation("research-question", "research-interviews"),
      relation("research-question", "research-observe"),
      relation("research-question", "research-synthesis"),
    ],
  };
}

type Branch = {
  id: string;
  title: string;
  icon: string;
  color: ColorName;
  leaves: [string, string];
  notes: string;
  children?: Graph;
};

function radialGraph(title: string, branches: [Branch, Branch, Branch, Branch]): Graph {
  const root = idea("big-idea", title, 486, 184, {
    kind: "root", color: "blue", icon: "bulb",
  });
  const graph: Graph = { nodes: [root], edges: [] };
  branches.forEach(({ id, title, color, icon, leaves, notes, children }, index) => {
    const left = index % 2 === 0;
    const y = index < 2 ? 94 : 422;
    const connect = (from: Idea, to: Idea, width: number) => {
      const edge = relation(from.id, to.id, "", COLORS[color].dot);
      edge.style = { ...edge.style, strokeWidth: width };
      if (left) {
        edge.sourceHandle = "left";
        edge.targetHandle = "right";
      }
      graph.edges.push(edge);
    };
    const branch = idea(id, title, left ? 222 : 792, y - 64, { color, icon, notes, children });
    graph.nodes.push(branch);
    connect(root, branch, 3.6);
    leaves.forEach((label, i) => {
      const leaf = idea(`${id}-${i}`, label, left ? 0 : 1030, y - 27 + (i ? 60 : -60), {
        color, compact: true, appearance: "minimal",
      });
      graph.nodes.push(leaf);
      connect(branch, leaf, 2.5);
    });
  });
  return graph;
}

export function discoveryGraph(): Graph {
  return radialGraph("Product discovery", [
    { id: "understand", title: "User research", color: "lavender", icon: "chat",
      leaves: ["User interviews", "Survey results"], children: researchGraph(),
      notes: "Who uses the product today? Collect examples of what people do and why." },
    { id: "explore", title: "Solutions", color: "green", icon: "plane",
      leaves: ["Feature ideas", "Prototypes"],
      notes: "Sketch three ways to solve the most frequent problem. Prototype the simplest one." },
    { id: "problems", title: "Pain points", color: "peach", icon: "puzzle",
      leaves: ["User friction", "Unmet needs"],
      notes: "Where do people hesitate, give up, or invent a workaround?" },
    { id: "meaningful", title: "Validation", color: "blue", icon: "aim",
      leaves: ["Usability tests", "Success metrics"],
      notes: "Choose a signal of success before running the first usability test." },
  ]);
}

export function opportunityGraph(): Graph {
  const graph: Graph = {
    nodes: [
      idea("big-idea", "A better everyday", 20, 225, {
        kind: "root",
        color: "green",
        subtitle: "One question. Endless possibilities.",
        notes: "How might we make the everyday feel a little more effortless?",
        tags: ["north star"],
        icon: "sparkles",
      }),
      idea("understand", "Understand our users", 348, 36, {
        color: "lavender",
        icon: "users",
        subtitle: "Start with people, not assumptions.",
        notes:
          "Great products begin with real people. Get curious about their needs, habits, and everyday friction.",
        tags: ["discovery", "research"],
        children: researchGraph(),
      }),
      idea("explore", "Explore possibilities", 348, 233, {
        color: "peach",
        icon: "lightbulb",
        subtitle: "Make room for the unexpected.",
        notes:
          "Go wide before going deep. No idea is too small, too ambitious, or too unusual.",
        tags: ["ideation"],
        children: {
          nodes: [
            idea("wild-ideas", "What if there were no limits?", 30, 160, {
              color: "peach",
              kind: "root",
            }),
            idea("small-bets", "Small bets, big learning", 370, 160, {
              color: "green",
              notes: "Pick one idea that can be prototyped in a day.",
            }),
          ],
          edges: [relation("wild-ideas", "small-bets", "try this")],
        },
      }),
      idea("meaningful", "Make it meaningful", 348, 420, {
        color: "green",
        icon: "target",
        subtitle: "Outcomes, not just outputs.",
        notes:
          "Define what a better everyday means. Choose a few signals that tell us we are making a difference.",
        tags: ["impact"],
      }),
      idea("interviews", "User interviews", 660, 0, {
        color: "lavender",
        icon: "message",
        compact: true,
        subtitle: "Listen before you build.",
        notes:
          "Recruit five people for a 30-minute conversation about their everyday routines.",
        tags: ["research"],
      }),
      idea("insights", "Patterns & insights", 660, 165, {
        color: "lavender",
        icon: "scan",
        compact: true,
        subtitle: "Find the story in the details.",
        notes:
          "Look across the interviews. What keeps coming up? What surprised us?",
        tags: ["synthesis"],
      }),
      idea("thought", "What if we made the complex feel simple?", 25, 425, {
        color: "peach",
        kind: "note",
        icon: "pin",
        subtitle: "A thought to come back to.",
        notes: "What if we made the complex feel simple?",
        appearance: "sticky",
      }),
    ],
    edges: [
      relation("big-idea", "understand", "understand", "#c0afd5"),
      relation("big-idea", "explore", "imagine", "#d6b99a"),
      relation("big-idea", "meaningful", "create impact", "#b0c4a5"),
      relation("understand", "interviews", "", "#c7b7df", true),
      relation("understand", "insights", "", "#c7b7df", true),
    ],
  };
  return graph;
}

export function templateGraph(template: string): Graph {
  if (template === "discovery") return discoveryGraph();
  if (template === "opportunity") return opportunityGraph();
  if (template === "swot") return radialGraph("SWOT analysis", [
    { id: "strength", title: "Strengths", color: "green", icon: "aim", leaves: ["Expertise", "Resources"], notes: "What can we do especially well?" },
    { id: "weakness", title: "Weaknesses", color: "peach", icon: "puzzle", leaves: ["Skill gaps", "Bottlenecks"], notes: "What holds us back?" },
    { id: "opportunity", title: "Opportunities", color: "blue", icon: "plane", leaves: ["New markets", "Partnerships"], notes: "Which external changes could help us?" },
    { id: "threat", title: "Threats", color: "lavender", icon: "chat", leaves: ["Competition", "Market shifts"], notes: "What risks should we address first?" },
  ]);
  if (template === "decision") {
    const nodes = [
      idea("start", "Proposal", 0, 185, { shape: "pill", color: "blue", icon: "file" }),
      idea("check", "Ready to ship?", 340, 151, { shape: "diamond", icon: "none" }),
      idea("launch", "Launch", 740, 30, { shape: "arrow", color: "green", icon: "plane" }),
      idea("revise", "Revise scope", 740, 340, { shape: "hexagon", color: "peach", icon: "puzzle" }),
    ];
    return { nodes, edges: [relation("start", "check"), relation("check", "launch", "Yes", COLORS.green.dot), relation("check", "revise", "No", COLORS.peach.dot)] };
  }
  if (template === "retro") {
    const root = idea("sprint", "Retrospective", 0, 190, { kind: "root", color: "blue", icon: "chat" });
    const prompts = [
      idea("start", "Start doing", 400, 0, { shape: "speech", color: "green", notes: "What should we try next sprint?" }),
      idea("stop", "Stop doing", 400, 200, { shape: "octagon", color: "peach", notes: "What costs more time than it saves?" }),
      idea("keep", "Keep doing", 400, 400, { shape: "document", color: "lavender", notes: "What helped us deliver?" }),
    ];
    return { nodes: [root, ...prompts], edges: prompts.map((n) => relation(root.id, n.id, "", COLORS[n.data.color].dot)) };
  }
  if (template === "research") return researchGraph();
  if (template === "brainstorm")
    return {
      nodes: [
        idea(uid(), "What could be possible?", 20, 210, {
          kind: "root",
          color: "green",
          subtitle: "Give your ideas a little space.",
        }),
      ],
      edges: [],
    };
  if (template === "reading") {
    const root = idea(uid(), "Ideas worth keeping", 20, 190, {
      kind: "root",
      color: "blue",
      subtitle: "Read. Reflect. Connect.",
    });
    const a = idea(uid(), "The Creative Act", 355, 30, {
      color: "peach",
      icon: "book",
      notes:
        "Creativity is not a rare ability. It is a fundamental aspect of being human.",
      tags: ["creativity"],
    });
    const b = idea(uid(), "Thinking in Systems", 355, 220, {
      color: "blue",
      icon: "book",
      notes: "Look at the relationships, not just the individual parts.",
      tags: ["systems"],
    });
    const c = idea(uid(), "Connections to explore", 355, 410, {
      color: "lavender",
      icon: "lightbulb",
      notes: "Where do these ideas overlap? What could I apply this week?",
    });
    return {
      nodes: [root, a, b, c],
      edges: [
        relation(root.id, a.id),
        relation(root.id, b.id),
        relation(root.id, c.id),
      ],
    };
  }
  return {
    nodes: [
      idea(uid(), "Your next big idea", 120, 180, {
        kind: "root",
        color: "green",
        subtitle: "Everything starts somewhere.",
      }),
    ],
    edges: [],
  };
}

export function createProject(
  name: string,
  template = "blank",
  description = "",
): Project {
  return {
    id: uid(),
    name: name.trim() || "Untitled map",
    description,
    color: "green",
    favorite: false,
    updatedAt: Date.now(),
    graph: templateGraph(template),
  };
}

export function initialWorkspace(): Workspace {
  const first = createProject(
    "Product discovery",
    "discovery",
    "Making space for the next big thing.",
  );
  first.favorite = true;
  first.color = "blue";
  const brand = createProject(
    "Brand direction",
    "research",
    "Finding our own point of view.",
  );
  brand.color = "lavender";
  brand.graph.nodes[0].data.label = "A brand that feels like us";
  brand.graph.nodes[1].data.label = "Our people";
  brand.graph.nodes[2].data.label = "Our personality";
  brand.graph.nodes[3].data.label = "Our visual world";
  const reading = createProject(
    "Reading notes",
    "reading",
    "Good ideas have a way of finding each other.",
  );
  reading.color = "peach";
  return {
    projects: [first, brand, reading],
    activeId: first.id,
    settings: DEFAULT_SETTINGS,
  };
}

export function getGraph(root: Graph, path: string[]): Graph {
  let graph = root;
  for (const id of path) {
    const child = graph.nodes.find((n) => n.id === id)?.data.children;
    if (!child) break;
    graph = child;
  }
  return graph;
}

export function updateGraph(
  root: Graph,
  path: string[],
  update: (graph: Graph) => Graph,
): Graph {
  if (!path.length) return update(root);
  const [id, ...rest] = path;
  return {
    ...root,
    nodes: root.nodes.map((n) =>
      n.id === id
        ? {
            ...n,
            data: {
              ...n.data,
              children: updateGraph(
                n.data.children || { nodes: [], edges: [] },
                rest,
                update,
              ),
            },
          }
        : n,
    ),
  };
}

// Persist the document, not React Flow's transient measurement and selection state.
export function cleanGraph(graph: Graph): Graph {
  return {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      type: n.type === "media" || n.type === "link" ? n.type : "idea",
      position: n.position,
      data: {
        ...n.data,
        dimmed: undefined,
        children: n.data.children ? cleanGraph(n.data.children) : undefined,
      },
    })),
    edges: graph.edges.map(({ selected: _selected, ...edge }) => edge),
    viewport: graph.viewport,
  };
}

export function searchGraph(
  graph: Graph,
  query: string,
  path: string[] = [],
): { node: Idea; path: string[] }[] {
  const q = query.toLowerCase();
  return graph.nodes.flatMap((node) => [
    ...(`${node.data.label} ${node.data.notes} ${node.data.tags.join(" ")}`
      .toLowerCase()
      .includes(q)
      ? [{ node, path }]
      : []),
    ...(node.data.children
      ? searchGraph(node.data.children, query, [...path, node.id])
      : []),
  ]);
}

export function markdownExport(project: Project): string {
  const walk = (graph: Graph, depth: number): string =>
    graph.nodes
      .map((node) => {
        const links = graph.edges
          .filter((e) => e.source === node.id)
          .map(
            (e) =>
              `- ${e.label || e.data?.kind || "Related to"}: ${graph.nodes.find((n) => n.id === e.target)?.data.label || "Idea"}`,
          )
          .join("\n");
        return `${"#".repeat(Math.min(depth, 6))} ${node.data.label}\n\n${node.data.link ? `${node.data.link.url}\n\n` : ""}${node.data.tags.length ? `Tags: ${node.data.tags.join(", ")}\n\n` : ""}${node.data.notes ? `${node.data.notes}\n\n` : ""}${links ? `${links}\n\n` : ""}${node.data.children ? walk(node.data.children, depth + 1) : ""}`;
      })
      .join("");
  return `# ${project.name}\n\n${project.description ? `${project.description}\n\n` : ""}${walk(project.graph, 2)}`;
}

export function markdownImport(text: string): Graph {
  const graph: Graph = { nodes: [], edges: [] };
  const stack: { depth: number; id: string }[] = [];
  let current: Idea | undefined;
  for (const line of text.split(/\r?\n/)) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const depth = heading[1].length;
      while (stack.length && stack[stack.length - 1].depth >= depth)
        stack.pop();
      const node = idea(
        uid(),
        heading[2],
        (depth - 1) * 290,
        graph.nodes.length * 165,
        { color: (Object.keys(COLORS) as ColorName[])[(depth - 1) % 6] },
      );
      if (stack.length)
        graph.edges.push(
          relation(stack[stack.length - 1].id, node.id, "contains"),
        );
      graph.nodes.push(node);
      stack.push({ depth, id: node.id });
      current = node;
    } else if (current) current.data.notes += `${line}\n`;
  }
  if (!graph.nodes.length)
    graph.nodes.push(idea(uid(), "Imported notes", 100, 100, { notes: text }));
  graph.nodes.forEach((n) => {
    n.data.notes = n.data.notes.trim();
  });
  return graph;
}

function nearestColor(value: unknown): ColorName {
  if (typeof value === "string" && value in COLORS) return value as ColorName;
  if (Array.isArray(value) && value.length === 3) {
    const [r, g, b] = value.map(Number);
    if (r > 180 && g < 130) return "pink";
    if (r > 180 && g > 120 && b < 130) return "peach";
    if (g > r && g > b) return "green";
    if (b > r + 45) return "blue";
    if (r > g && b > g) return "lavender";
  }
  return "lavender";
}

// Accept both web documents and the original Rust/serde IdeaMap format.
export function parseProject(
  value: unknown,
  fallbackName = "Imported map",
): Project {
  if (!value || typeof value !== "object")
    throw new Error("This file is not a valid IdeaMap document.");
  const raw = value as Record<string, unknown>;
  const rawGraph = (raw.graph || raw) as Record<string, unknown>;
  if (!Array.isArray(rawGraph.nodes))
    throw new Error("This map is missing its nodes.");
  if (rawGraph.nodes.length > 3000)
    throw new Error("Please import a map with fewer than 3,000 nodes.");
  const string = (v: unknown, fallback = "") =>
    typeof v === "string" ? v : fallback;
  const number = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? v : 0;
  const nodes: Idea[] = rawGraph.nodes.map((value, index) => {
    if (!value || typeof value !== "object")
      throw new Error("A node in this file is invalid.");
    const n = value as Record<string, unknown>;
    const d = (n.data && typeof n.data === "object" ? n.data : n) as Record<
      string,
      unknown
    >;
    const pos = (n.position || {}) as Record<string, unknown>;
    const child = d.children || n.sub;
    const shape = string(d.shape, "rounded").toLowerCase();
    const appearance = string(d.appearance || d.theme, "soft").toLowerCase();
    const attachments = Array.isArray(d.attachments)
      ? d.attachments.filter(
          (a): a is Attachment =>
            !!a &&
            typeof a === "object" &&
            typeof a.name === "string" &&
            (typeof a.key === "string" ||
              (typeof a.url === "string" &&
                /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[^,]*)?,/i.test(a.url))),
        )
      : [];
    const media = isMedia(d.media) ? d.media : undefined;
    const link = !media && isLinkData(d.link) ? cleanLink(d.link) : undefined;
    const made = idea(
      string(n.id, `import-${index}-${uid()}`),
      string(d.label || n.title, "Untitled idea"),
      number(pos.x ?? n.x),
      number(pos.y ?? n.y),
      {
        subtitle: string(d.subtitle),
        notes: string(d.notes || n.text),
        tags: Array.isArray(d.tags)
          ? d.tags.filter((t): t is string => typeof t === "string")
          : string(d.tags)
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
        color: nearestColor(d.color),
        kind: ["root", "note"].includes(string(d.kind))
          ? (d.kind as "root" | "note")
          : appearance === "sticky"
            ? "note"
            : "idea",
        icon: string(d.icon, "sparkles"),
        compact: d.compact === true,
        shape: (shapeNames.includes(shape as ShapeName)
          ? shape
          : shape === "rect"
            ? "rectangle"
            : "rounded") as ShapeName,
        appearance: ([
          "soft",
          "minimal",
          "outline",
          "glass",
          "neon",
          "sticky",
        ].includes(appearance)
          ? appearance
          : "soft") as StyleName,
        attachments,
        media,
        children: child ? parseProject(child).graph : undefined,
      },
    );
    if (media)
      return {
        ...made,
        type: "media",
        data: { ...made.data, kind: "media", media },
      };
    if (link)
      return {
        ...made,
        type: "link",
        data: { ...made.data, kind: "link", media: undefined, link },
      };
    return made;
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length)
    throw new Error("This map contains duplicate node IDs.");
  const edges: Relation[] = (
    Array.isArray(rawGraph.edges) ? rawGraph.edges : []
  ).flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const e = value as Record<string, unknown>;
    const source = string(e.source || e.from);
    const target = string(e.target || e.to);
    if (!ids.has(source) || !ids.has(target) || source === target) return [];
    const oldStyle =
      e.style && typeof e.style === "object"
        ? (e.style as Record<string, unknown>)
        : {};
    const data =
      e.data && typeof e.data === "object"
        ? (e.data as Record<string, unknown>)
        : {};
    const kindNames: Record<string, string> = {
      Related: "related to",
      Supports: "supports",
      DependsOn: "depends on",
      Contradicts: "contradicts",
      References: "references",
      CausedBy: "caused by",
    };
    const kind = string(data.kind, kindNames[string(e.kind)] || "related to");
    const nativeColor =
      Array.isArray(e.color) && e.color.length === 3
        ? `#${e.color
            .map((v) =>
              Math.max(0, Math.min(255, Number(v) || 0))
                .toString(16)
                .padStart(2, "0"),
            )
            .join("")}`
        : relationDefaults(kind).color;
    const edge = relation(
      source,
      target,
      string(e.label),
      string(oldStyle.stroke, nativeColor),
    );
    edge.id = string(e.id, uid());
    const handleNames = ["left", "right", "top", "bottom"];
    const fromHandle = string(e.sourceHandle, string(e.fs).toLowerCase());
    const toHandle = string(e.targetHandle, string(e.ts).toLowerCase());
    edge.sourceHandle = handleNames.includes(fromHandle) ? fromHandle : "right";
    edge.targetHandle = handleNames.includes(toHandle) ? toHandle : "left";
    edge.style = {
      ...edge.style,
      strokeWidth: Math.max(
        1,
        Math.min(8, number(oldStyle.strokeWidth || e.w) || 1.5),
      ),
    };
    const nativeDirections: Record<string, string> = {
      Fwd: "forward",
      Back: "backward",
      Both: "both",
      Nothing: "none",
    };
    const nativeStyles: Record<string, string> = {
      Solid: "solid",
      Dashed: "dashed",
      Dotted: "dotted",
      DashDot: "dash-dot",
    };
    edge.data = {
      kind,
      direction: string(
        data.direction,
        nativeDirections[string(e.dir)] || "none",
      ),
      lineStyle: string(
        data.lineStyle,
        nativeStyles[string(e.style)] || "solid",
      ),
    };
    edge.style.strokeDasharray =
      edge.data.lineStyle === "dashed"
        ? "6 5"
        : edge.data.lineStyle === "dotted"
          ? "2 5"
          : edge.data.lineStyle === "dash-dot"
            ? "9 4 2 4"
            : undefined;
    if (edge.data.direction === "forward" || edge.data.direction === "both")
      edge.markerEnd = {
        type: MarkerType.ArrowClosed,
        color: string(edge.style.stroke),
      };
    if (edge.data.direction === "backward" || edge.data.direction === "both")
      edge.markerStart = {
        type: MarkerType.ArrowClosed,
        color: string(edge.style.stroke),
      };
    return [edge];
  });
  const view = rawGraph.viewport || rawGraph.view;
  let viewport: Viewport | undefined;
  if (view && typeof view === "object") {
    const v = view as Record<string, unknown>;
    viewport = {
      x: number(v.x),
      y: number(v.y),
      zoom: Math.max(0.2, Math.min(2.5, number(v.zoom ?? v.k) || 1)),
    };
  }
  return {
    id: uid(),
    name: string(raw.name, fallbackName),
    description: string(raw.description),
    color: nearestColor(raw.color),
    favorite: raw.favorite === true,
    updatedAt: Date.now(),
    graph: { nodes, edges, viewport },
  };
}

/** Validates and normalizes a workspace document from browser or file storage. */
export function parseWorkspaceDoc(doc: {
  projects?: unknown;
  activeId?: unknown;
  settings?: unknown;
}): Workspace | null {
  if (!doc || !Array.isArray(doc.projects) || !doc.projects.length) return null;
  try {
    const projects = doc.projects.map((p: Project) => ({
      ...parseProject(p),
      id: p.id,
      updatedAt: p.updatedAt || Date.now(),
    }));
    const settings = {
      ...DEFAULT_SETTINGS,
      ...(doc.settings as Partial<Settings> | undefined),
    };
    if (!THEMES.includes(settings.theme)) settings.theme = "Light";
    settings.autosave = Math.max(
      300,
      Math.min(2000, Number(settings.autosave) || 700),
    );
    return {
      projects,
      activeId: projects.some((p: Project) => p.id === doc.activeId)
        ? (doc.activeId as string)
        : projects[0].id,
      settings,
    };
  } catch {
    return null;
  }
}

export function loadWorkspace(): Workspace {
  try {
    const parsed = parseWorkspaceDoc(
      JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"),
    );
    if (parsed) return parsed;
  } catch {
    /* A damaged local document must not prevent the workspace from opening. */
  }
  return initialWorkspace();
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(size: number) {
  return size < 1024
    ? `${size} B`
    : size < 1024 * 1024
      ? `${(size / 1024).toFixed(1)} KB`
      : `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function relativeTime(time: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}
