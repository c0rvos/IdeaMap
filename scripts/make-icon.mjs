// Generates the IdeaMap app icon (no dependencies) from the logo design in
// public/favicon.svg. Writes public/icon.png (256px) and a classic
// multi-size public/icon.ico (16-256px BMP entries) that electron-builder accepts.
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TILE = [0x50, 0x50, 0xef];
const MARK = [255, 255, 255];

// Signed-distance helpers, in the 40×40 viewBox space of favicon.svg
const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
};
const sdSegment = (x, y, ax, ay, bx, by) => {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (ax + t * vx), y - (ay + t * vy));
};

/** Inside the rounded tile? */
const inTile = (x, y) => sdRoundRect(x, y, 20, 20, 20, 20, 11) < 0;

function inShape(x, y) {
  const dx = Math.abs(x - 30), dy = Math.abs(y - 10);
  return Math.hypot(x - 10, y - 29) <= 4.3 ||
    Math.hypot(x - 11, y - 11) <= 4 ||
    Math.hypot(x - 29, y - 28) <= 4 ||
    Math.hypot(x - 20, y - 19) <= 5 ||
    Math.max(dx, dy) + 2.5 * Math.min(dx, dy) <= 7 ||
    sdSegment(x, y, 10, 29, 20, 19) <= 1.7 ||
    sdSegment(x, y, 20, 19, 29, 28) <= 1.7 ||
    sdSegment(x, y, 11, 11, 20, 19) <= 1.7 ||
    sdSegment(x, y, 20, 19, 30, 10) <= 1.7;
}

/** Renders the logo into an RGBA buffer at any size. */
function render(S) {
  const rgba = Buffer.alloc(S * S * 4);
  const N = 3; // 3×3 supersampling grid
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let dark = 0;
      let light = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const u = (x + (sx + 0.5) / N) * (40 / S);
          const v = (y + (sy + 0.5) / N) * (40 / S);
          if (!inTile(u, v)) continue;
          if (inShape(u, v)) dark++;
          else light++;
        }
      }
      const total = dark + light;
      const i = (y * S + x) * 4;
      if (total) {
        for (let c = 0; c < 3; c++)
          rgba[i + c] = Math.round((MARK[c] * dark + TILE[c] * light) / total);
        rgba[i + 3] = Math.round((total / (N * N)) * 255);
      }
    }
  }
  return rgba;
}

// ---- PNG encoding (for icon.png and the 256px entry) ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};

function pngEncode(S, rgba) {
  const stride = S * 4;
  const raw = Buffer.alloc((stride + 1) * S);
  for (let y = 0; y < S; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0);
  ihdr.writeUInt32BE(S, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** BITMAPINFOHEADER + bottom-up BGRA rows + (empty) AND mask, as used inside .ico files. */
function bmpEncode(S, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0); // header size
  header.writeInt32LE(S, 4); // width
  header.writeInt32LE(S * 2, 8); // XOR + AND heights
  header.writeUInt16LE(1, 12); // planes
  header.writeUInt16LE(32, 14); // bits per pixel
  header.writeUInt32LE(0, 16); // BI_RGB
  header.writeUInt32LE(S * S * 4, 20); // XOR size

  const xor = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const src = ((S - 1 - y) * S + x) * 4; // bottom-up rows
      const dst = (y * S + x) * 4;
      xor[dst] = rgba[src + 2]; // B
      xor[dst + 1] = rgba[src + 1]; // G
      xor[dst + 2] = rgba[src]; // R
      xor[dst + 3] = rgba[src + 3]; // A
    }
  }
  const maskRow = Math.ceil(S / 32) * 4; // 1bpp rows, 4-byte aligned
  const mask = Buffer.alloc(maskRow * S);
  return Buffer.concat([header, xor, mask]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map((S) => ({
  size: S,
  rgba: render(S),
}));

const publicDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
);
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(
  path.join(publicDir, "icon.png"),
  pngEncode(256, images.find((i) => i.size === 256).rgba),
);

// ---- Classic ICO: directory + BMP images (PNG-compressed entries confuse some parsers) ----
const bmps = images.map((i) => ({ size: i.size, data: bmpEncode(i.size, i.rgba) }));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(bmps.length, 4); // image count
const entries = Buffer.alloc(16 * bmps.length);
let offset = 6 + entries.length;
bmps.forEach((img, i) => {
  const e = entries.subarray(i * 16, i * 16 + 16);
  e[0] = img.size === 256 ? 0 : img.size; // width (0 means 256)
  e[1] = img.size === 256 ? 0 : img.size; // height
  e[2] = 0; // palette
  e[3] = 0; // reserved
  e.writeUInt16LE(1, 4); // planes
  e.writeUInt16LE(32, 6); // bits per pixel
  e.writeUInt32LE(img.data.length, 8); // data size
  e.writeUInt32LE(offset, 12); // data offset
  offset += img.data.length;
});
fs.writeFileSync(
  path.join(publicDir, "icon.ico"),
  Buffer.concat([header, entries, ...bmps.map((b) => b.data)]),
);
console.log(
  "icon written:",
  path.join(publicDir, "icon.png"),
  "and icon.ico (" + sizes.join("/") + "px)",
);
