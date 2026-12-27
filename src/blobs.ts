import { useEffect, useState } from "react";
import {
  uid,
  type Graph,
  type Project,
  type MediaKind,
  mediaKind,
} from "./model";
import { desktopBridge } from "./desktop";

// In the browser, files live in IndexedDB so videos and large documents fit.
// In the desktop app they are written into the chosen storage folder instead
// (<storage dir>/media/<key>.media, first line records the MIME type).
// The map document only stores a small key that points at the file.
const DB_NAME = "ideamap-files";
const STORE = "blobs";
type FileRef = { key?: string; url?: string };

const diskStorage = () => desktopBridge()?.storage;

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function putBlob(key: string, blob: Blob) {
  const storage = diskStorage();
  if (storage) {
    const ok = await storage.writeMedia(
      key,
      blob.type || "application/octet-stream",
      await blob.arrayBuffer(),
    );
    if (!ok) throw new Error("The file could not be written to the storage folder.");
    return;
  }
  await run("readwrite", (s) => s.put(blob, key));
}
export const getBlob = async (key: string): Promise<Blob | undefined> => {
  const storage = diskStorage();
  if (storage) {
    const media = await storage.readMedia(key);
    return media ? new Blob([media.data], { type: media.type }) : undefined;
  }
  return run<Blob | undefined>("readonly", (s) => s.get(key));
};
export async function deleteBlob(key: string) {
  const storage = diskStorage();
  if (storage) {
    await storage.deleteMedia(key);
    return;
  }
  await run("readwrite", (s) => s.delete(key));
}
export async function blobKeys(): Promise<string[]> {
  const storage = diskStorage();
  if (storage) return storage.listMedia();
  return (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())).map(
    String,
  );
}

const urlCache = new Map<string, string>();
export async function blobUrl(key: string): Promise<string | undefined> {
  const cached = urlCache.get(key);
  if (cached) return cached;
  const blob = await getBlob(key);
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

/** Resolves a stored file to a displayable URL. `fallback` supports older data-URL attachments. */
export function useBlobUrl(
  key?: string,
  fallback?: string,
): string | undefined {
  const [url, setUrl] = useState<string | undefined>(
    () => (key && urlCache.get(key)) || fallback,
  );
  useEffect(() => {
    if (!key) {
      setUrl(fallback);
      return;
    }
    let alive = true;
    blobUrl(key)
      .then((u) => {
        if (alive) setUrl(u ?? fallback);
      })
      .catch(() => {
        if (alive) setUrl(fallback);
      });
    return () => {
      alive = false;
    };
  }, [key, fallback]);
  return url;
}

/** Reads the natural size of images and videos so the canvas item keeps its proportions. */
export function measureMedia(
  file: File,
  kind: MediaKind,
): Promise<{ w?: number; h?: number }> {
  if (kind !== "image" && kind !== "video") return Promise.resolve({});
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const done = (w?: number, h?: number) => {
      URL.revokeObjectURL(url);
      resolve({ w, h });
    };
    if (kind === "image") {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = () => done();
      img.src = url;
    } else {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => done(video.videoWidth, video.videoHeight);
      video.onerror = () => done();
      video.src = url;
    }
  });
}

async function mapFiles(
  graph: Graph,
  fn: <T extends FileRef>(ref: T) => Promise<T>,
): Promise<Graph> {
  const nodes = await Promise.all(
    graph.nodes.map(async (node) => ({
      ...node,
      data: {
        ...node.data,
        media: node.data.media ? await fn(node.data.media) : undefined,
        attachments: await Promise.all(node.data.attachments.map((a) => fn(a))),
        children: node.data.children
          ? await mapFiles(node.data.children, fn)
          : undefined,
      },
    })),
  );
  return { ...graph, nodes };
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Export: embeds stored files so the JSON document is portable on another computer. */
export function embedFiles(graph: Graph): Promise<Graph> {
  return mapFiles(graph, async <T extends FileRef>(ref: T): Promise<T> => {
    if (!ref.key || ref.url) return ref;
    const blob = await getBlob(ref.key);
    return blob ? { ...ref, url: await toDataUrl(blob) } : ref;
  });
}

/** Import: moves embedded data-URL files into local storage with fresh keys. */
export function storeEmbedded(graph: Graph): Promise<Graph> {
  return mapFiles(graph, async <T extends FileRef>(ref: T): Promise<T> => {
    if (!ref.url || !ref.url.startsWith("data:")) return ref;
    const blob = await (await fetch(ref.url)).blob();
    const key = uid();
    await putBlob(key, blob);
    const next: FileRef = { ...ref, key };
    delete next.url;
    return next as T;
  });
}

function collectKeys(graph: Graph, into: Set<string>) {
  for (const node of graph.nodes) {
    if (node.data.media?.key) into.add(node.data.media.key);
    for (const a of node.data.attachments) if (a.key) into.add(a.key);
    if (node.data.children) collectKeys(node.data.children, into);
  }
}

/** Removes stored files that no map or backup refers to any more. */
export async function collectGarbage(projects: Project[]) {
  const used = new Set<string>();
  projects.forEach((p) => collectKeys(p.graph, used));
  const keys = await blobKeys();
  await Promise.all(keys.filter((k) => !used.has(k)).map(deleteBlob));
}

export const kindOf = (item: {
  type: string;
  name: string;
  kind?: MediaKind;
}): MediaKind => item.kind ?? mediaKind(item.type, item.name);
