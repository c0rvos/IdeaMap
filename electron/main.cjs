const { app, BrowserWindow, ipcMain, protocol, shell, dialog } = require("electron");
const { constants: fsConstants } = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const distRoot = path.join(root, "dist");
const maxOpenBytes = 200 * 1024 * 1024;
let mainWindow;

protocol.registerSchemesAsPrivileged([
  {
    scheme: "ideamap",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

async function registerAppProtocol() {
  protocol.handle("ideamap", async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== "app") return new Response("Not found", { status: 404 });
      const pathname = decodeURIComponent(url.pathname);
      const relativePath = pathname.replace(/^[/\\]+/, "") || "index.html";
      const filePath = path.resolve(distRoot, relativePath);
      if (!filePath.startsWith(`${distRoot}${path.sep}`)) {
        return new Response("Not found", { status: 404 });
      }
      const contents = await fs.readFile(filePath);
      const contentType = contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
      return new Response(contents, { headers: { "content-type": contentType } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

function asBuffer(value) {
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  throw new Error("The file contents could not be read.");
}

function safeFileName(value) {
  const name = path
    .basename(String(value).replace(/\\/g, "/"))
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim();
  return name && name !== "." ? name : "attachment";
}

async function hasExecutable(name) {
  for (const folder of (process.env.PATH || "").split(path.delimiter)) {
    if (!folder) continue;
    try {
      await fs.access(path.join(folder, name), fsConstants.X_OK);
      return true;
    } catch {
      // Keep checking PATH entries; Linux systems may not include the desktop opener.
    }
  }
  return false;
}

ipcMain.handle("ideamap:open-file", async (event, payload) => {
  try {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      throw new Error("This file request did not come from the IdeaMap window.");
    }
    if (!payload || typeof payload.name !== "string") {
      throw new Error("This file has an invalid name.");
    }

    const bytes = asBuffer(payload.data);
    if (!bytes.length) throw new Error("This file is empty.");
    if (bytes.byteLength > maxOpenBytes) {
      throw new Error("Files larger than 200 MB cannot be opened from IdeaMap.");
    }

    // Give the operating system a real file path so its registered desktop app can open it.
    const folder = path.join(app.getPath("temp"), "IdeaMap", "open-with");
    await fs.mkdir(folder, { recursive: true });
    const filePath = path.join(folder, `${randomUUID()}-${safeFileName(payload.name)}`);
    await fs.writeFile(filePath, bytes, { mode: 0o600 });

    if (process.platform === "linux" && !(await hasExecutable("xdg-open"))) {
      return {
        ok: false,
        error: "No Linux desktop opener (xdg-open) is installed on this computer.",
      };
    }

    let openTimeout;
    const error = await Promise.race([
      shell.openPath(filePath),
      new Promise((resolve) => {
        openTimeout = setTimeout(
          () => resolve("The system did not respond to the open request."),
          12000,
        );
        openTimeout.unref();
      }),
    ]);
    clearTimeout(openTimeout);
    return error ? { ok: false, error } : { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The system could not open this file.",
    };
  }
});

ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle("window:close", () => mainWindow?.close());

/* ---------- File storage: the workspace lives in a folder the user can choose ---------- */

const safeMediaKey = (key) =>
  typeof key === "string" && /^[\w-]{6,64}$/.test(key) ? key : null;
const safeDocName = (name) =>
  name === "workspace.json" || name === "backups.json" ? name : null;

function storageConfigPath() {
  return path.join(app.getPath("userData"), "ideamap-storage.json");
}

function defaultStorageDir() {
  let base = "documents";
  try {
    if (!app.getPath("documents")) base = "userData";
  } catch {
    base = "userData";
  }
  return path.join(app.getPath(base), "IdeaMap");
}

async function currentStorageDir() {
  try {
    const config = JSON.parse(await fs.readFile(storageConfigPath(), "utf8"));
    if (typeof config.directory === "string" && config.directory)
      return config.directory;
  } catch {
    /* No custom folder yet: use the default. */
  }
  return defaultStorageDir();
}

const storage = require("./storage.cjs")(app.isPackaged, currentStorageDir);

async function copyStorage(fromDir, toDir) {
  if (!fromDir || fromDir === toDir) return;
  for (const name of ["workspace.json", "backups.json"]) {
    try {
      await fs.copyFile(path.join(fromDir, name), path.join(toDir, name));
    } catch {
      /* Missing files simply do not carry over. */
    }
  }
  try {
    const from = path.join(fromDir, "media");
    const to = path.join(toDir, "media");
    await fs.mkdir(to, { recursive: true });
    for (const file of await fs.readdir(from)) {
      await fs.copyFile(path.join(from, file), path.join(to, file));
    }
  } catch {
    /* No media folder in the old place: nothing to move. */
  }
}

ipcMain.handle("storage:get-dir", () => currentStorageDir());

ipcMain.handle("storage:choose-dir", async (event) => {
  try {
    if (!mainWindow || event.sender !== mainWindow.webContents)
      return { ok: false };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose where IdeaMap keeps your work",
      buttonLabel: "Use this folder",
      defaultPath: await currentStorageDir(),
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) return { ok: false };
    const previous = await currentStorageDir();
    const directory = result.filePaths[0];
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(
      storageConfigPath(),
      JSON.stringify({ directory }, null, 2),
      "utf8",
    );
    // Carry the existing work over so nothing is lost when the place changes.
    await copyStorage(previous, directory);
    return { ok: true, directory };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not change the folder.",
    };
  }
});

ipcMain.handle("storage:read", async (_event, name) => {
  const file = safeDocName(name);
  if (!file) return null;
  return (await storage("read", file))?.toString("utf8") ?? null;
});

ipcMain.handle("storage:write", async (_event, name, content) => {
  const file = safeDocName(name);
  if (!file || typeof content !== "string") return false;
  try {
    await storage("write", file, content);
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle("storage:read-media", async (_event, key) => {
  const safe = safeMediaKey(key);
  if (!safe) return null;
  try {
    const data = await storage("read", safe);
    if (!data) return null;
    // The first line of the file records the original MIME type.
    const newline = data.indexOf(0x0a);
    const header = newline > 0 ? data.subarray(0, newline).toString("utf8") : "";
    let type = "application/octet-stream";
    try {
      type = JSON.parse(header).type || type;
    } catch {
      type = header || type;
    }
    return {
      type,
      data: data.buffer.slice(data.byteOffset + newline + 1, data.byteOffset + data.length),
    };
  } catch {
    return null;
  }
});

ipcMain.handle("storage:write-media", async (_event, key, type, data) => {
  const safe = safeMediaKey(key);
  if (!safe || typeof type !== "string") return false;
  try {
    const header = `${JSON.stringify({ type })}\n`;
    await storage("write", safe, Buffer.concat([Buffer.from(header), Buffer.from(data)]));
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle("storage:delete-media", async (_event, key) => {
  const safe = safeMediaKey(key);
  if (!safe) return;
  try {
    await storage("delete", safe);
  } catch {
    /* Already gone. */
  }
});

ipcMain.handle("storage:list-media", async () => {
  try {
    return (await storage("list"))?.toString("utf8").split("\n").filter(Boolean) ?? [];
  } catch {
    return [];
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: "#f8f9f5",
    frame: false,
    icon: path.join(root, "public", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Keep the renderer's custom maximize/restore button in sync with the OS.
  const sendMaximizeState = () =>
    mainWindow?.webContents.send("window:maximized", mainWindow.isMaximized());
  mainWindow.on("maximize", sendMaximizeState);
  mainWindow.on("unmaximize", sendMaximizeState);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith("ideamap://app/")) return;
    event.preventDefault();
    if (url.startsWith("https://")) void shell.openExternal(url);
  });

  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL("ideamap://app/index.html");
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId("com.ideamap.desktop");
  return registerAppProtocol().then(createWindow);
}).then(() => {
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
