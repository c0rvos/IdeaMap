const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const storage = require("../electron/storage.cjs");

test("Rust storage preserves documents and binary attachments", async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ideamap-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const run = storage(false, () => folder);
  assert.equal(await run("read", "workspace.json"), null);
  const doc = '{"title":"Plan 📝"}';
  await Promise.all([run("write", "workspace.json", "{}"), run("write", "workspace.json", doc)]);
  assert.equal(String(await run("read", "workspace.json")), doc);
  await run("write", "backups.json", "[]");
  assert.equal(String(await run("read", "backups.json")), "[]");
  const bytes = Buffer.from([10, 0, 255, 7]);
  await run("write", "media01", bytes);
  assert.deepEqual(await run("read", "media01"), bytes);
  assert.equal(String(await run("list")).trim(), "media01");
  await run("delete", "media01");
  assert.equal(await run("read", "media01"), null);
  await assert.rejects(run("read", "../outside"));
});
