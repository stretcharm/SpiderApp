const fs = require("node:fs");
const path = require("node:path");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function atomicWriteJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tempFile = `${filePath}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tempFile, filePath);
}

function readJsonOrDefault(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return defaultValue;
  }
}

function makeStorePaths(baseDir) {
  return {
    game: path.join(baseDir, "game-state.json"),
    stats: path.join(baseDir, "stats.json"),
    achievements: path.join(baseDir, "achievements.json")
  };
}

module.exports = {
  atomicWriteJson,
  readJsonOrDefault,
  makeStorePaths
};
