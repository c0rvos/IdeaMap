# IdeaMap 0.2.0 — Release Notes

A fresh look, more ways to shape your ideas, and a Rust-powered storage engine on desktop.

## Highlights

- **Rust storage backend (desktop)** — workspace documents, backups, and media files are now written by a small Rust binary bundled with the app. Writes are atomic, validated, and serialized to protect existing data.
- **New identity** — redesigned indigo constellation logo, refreshed colors, bundled DM Sans font, and regenerated Windows icons.
- **12 node shapes** — rounded, rectangle, pill, ellipse, diamond, hexagon, octagon, arrow, chevron, slant, speech, and document. Add them from the floating toolbar or change an idea's shape and illustration in its details panel.
- **8 starter templates** — Blank, Product discovery, Research & insights, Reading notes, Decision tree, SWOT analysis, Retrospective, and Opportunity map.
- **Illustrations and radial maps** — five custom illustrations for idea cards and a clearer radial layout for the default discovery map.
- **Cleaner workspace** — floating tool dock, compact header with save indicator, details panel that opens only when you select an idea, and automatic re-fit when panels resize.
- **Snapshot sharing in the browser** — Share creates a self-contained link that opens as an editable local copy. Large maps and maps with local files use Export instead.

## Fixes and maintenance

- Repaired the icon dependency and bundled the font locally.
- Removed unused legacy dialog code and tightened TypeScript build checks (`npm run build` now type-checks first).
- Storage load errors are reported honestly instead of risking overwriting saved work.
- Updated browser tests; all 38 pass. Added a Rust storage test (`npm run test:storage`).

## Upgrading

Existing files in your chosen storage folder (`workspace.json`, `backups.json`, `media/`) are compatible and carried over automatically. Releases are unsigned, so Windows may show a SmartScreen prompt. Building from source requires stable Rust and Cargo.

**Windows builds:** `IdeaMap-Setup-0.2.0.exe` and `IdeaMap-Portable-0.2.0.exe`.
