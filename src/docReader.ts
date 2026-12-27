// Identifies readable document types and extracts text / structured views
// for files uploaded to IdeaMap or linked online.

export type DocType =
  | "pdf"
  | "markdown"
  | "code"
  | "text"
  | "json"
  | "csv"
  | "tsv"
  | "html"
  | "xml"
  | "unsupported";

const CODE_EXTENSIONS = new Set([
  "js",
  "jsx",
  "ts",
  "tsx",
  "mjs",
  "cjs",
  "rs", // Rust!
  "py",
  "go",
  "c",
  "cpp",
  "h",
  "hpp",
  "java",
  "kt",
  "kts",
  "swift",
  "rb",
  "php",
  "sh",
  "bash",
  "zsh",
  "sql",
  "css",
  "scss",
  "sass",
  "less",
  "yaml",
  "yml",
  "toml",
  "ini",
  "env",
  "dockerfile",
  "graphql",
  "gql",
  "prisma",
  "lua",
  "r",
]);

export function detectDocType(name: string, mime = ""): DocType {
  const ext = (name.split(".").pop() || "").toLowerCase();
  const lowerMime = mime.toLowerCase();

  if (ext === "pdf" || lowerMime === "application/pdf") return "pdf";
  if (ext === "md" || ext === "markdown" || lowerMime === "text/markdown")
    return "markdown";
  if (ext === "json" || lowerMime === "application/json") return "json";
  if (ext === "csv" || lowerMime === "text/csv") return "csv";
  if (ext === "tsv" || lowerMime === "text/tab-separated-values") return "tsv";
  if (ext === "html" || ext === "htm" || lowerMime === "text/html") return "html";
  if (ext === "xml" || lowerMime === "text/xml" || lowerMime === "application/xml")
    return "xml";
  if (
    CODE_EXTENSIONS.has(ext) ||
    name.toLowerCase() === "dockerfile" ||
    name.toLowerCase() === "makefile"
  )
    return "code";
  if (
    ext === "txt" ||
    ext === "log" ||
    ext === "rtf" ||
    lowerMime.startsWith("text/")
  )
    return "text";

  return "unsupported";
}

export function isDocReadable(name: string, mime = ""): boolean {
  return detectDocType(name, mime) !== "unsupported";
}
