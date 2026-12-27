const { spawn } = require("node:child_process");
const path = require("node:path");

const executable = process.platform === "win32" ? "ideamap-storage.exe" : "ideamap-storage";

// Keep binary data out of command-line arguments. Only the main process chooses the folder.
module.exports = function storage(packaged, directory) {
  const binary = path.join(packaged ? process.resourcesPath :
    path.join(__dirname, "..", "backend", "target", "release"), executable);
  let queue = Promise.resolve();
  return function request(action, key = "", input) {
    const task = queue.then(async () => {
      const folder = await directory();
      return new Promise((resolve, reject) => {
        const size = input === undefined ? 0 : Buffer.byteLength(input);
        const child = spawn(binary, [folder, action, key, String(size)], { windowsHide: true });
        const chunks = [];
        let error = "";
        child.on("error", reject);
        child.stdin.on("error", reject);
        child.stdout.on("data", chunk => chunks.push(chunk));
        child.stderr.on("data", chunk => { error += chunk; });
        child.on("close", code => {
          if (code === 0) resolve(Buffer.concat(chunks));
          else if (code === 2 && action !== "write") resolve(null);
          else reject(new Error(error || "Storage backend failed"));
        });
        child.stdin.end(input);
      });
    });
    queue = task.catch(() => {});
    return task;
  };
};
