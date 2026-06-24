const fs = require("node:fs");
const path = require("node:path");

function listFilesRecursive(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory() ? listFilesRecursive(fullPath) : [fullPath];
  });
}

describe("source tree", () => {
  it("has no .js/.ts files sharing a basename under src/", () => {
    const srcDir = path.join(__dirname, "..", "src");
    const files = listFilesRecursive(srcDir);
    const byBasenameWithoutExt = new Map();

    for (const file of files) {
      const ext = path.extname(file);
      if (ext !== ".js" && ext !== ".ts") continue;
      const key = file.slice(0, -ext.length);
      if (!byBasenameWithoutExt.has(key)) byBasenameWithoutExt.set(key, new Set());
      byBasenameWithoutExt.get(key).add(ext);
    }

    const collisions = [...byBasenameWithoutExt.entries()]
      .filter(([, exts]) => exts.has(".js") && exts.has(".ts"))
      .map(([key]) => key);

    expect(collisions).toEqual([]);
  });
});
