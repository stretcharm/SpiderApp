const fs = require("node:fs");
const fsPromises = require("node:fs").promises;
const path = require("node:path");

async function ensureDir(dirPath) {
  try {
    await fsPromises.mkdir(dirPath, { recursive: true });
  } catch (err) {
    // Ignore errors if directory already exists
    if (err.code !== 'EEXIST') throw err;
  }
}

async function atomicWriteJson(filePath, data) {
  await ensureDir(path.dirname(filePath));
  const tempFile = `${filePath}.tmp`;
  try {
    await fsPromises.writeFile(tempFile, JSON.stringify(data, null, 2), "utf-8");
    await fsPromises.rename(tempFile, filePath);
  } catch (err) {
    // Clean up temp file on failure
    try {
      await fsPromises.unlink(tempFile);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

async function readJsonOrDefault(filePath, defaultValue) {
  try {
    // Check if file exists before attempting read
    await fsPromises.access(filePath, fs.constants.F_OK);
    const raw = await fsPromises.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    // Return default on any error (file not found, parse error, etc.)
    return defaultValue;
  }
}

function makeStorePaths(baseDir) {
  return {
    game: path.join(baseDir, "game-state.json"),
    stats: path.join(baseDir, "stats.json"),
    achievements: path.join(baseDir, "achievements.json"),
    preferences: path.join(baseDir, "preferences.json")
  };
}

module.exports = {
  atomicWriteJson,
  readJsonOrDefault,
  makeStorePaths
};
