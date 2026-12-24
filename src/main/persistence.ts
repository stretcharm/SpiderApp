import * as fs from 'node:fs';
import { promises as fsPromises } from 'node:fs';
import * as path from 'node:path';

export async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fsPromises.mkdir(dirPath, { recursive: true });
  } catch (err: any) {
    if (err && err.code !== 'EEXIST') throw err;
  }
}

let tempFileCounter = 0;

const writeChains = new Map<string, Promise<void>>();

async function writeTextNow(filePath: string, text: string): Promise<void> {
  await ensureDir(path.dirname(filePath));
  const tempFile = `${filePath}.${process.pid}.${tempFileCounter++}.tmp`;
  try {
    await fsPromises.writeFile(tempFile, text, 'utf-8');
    await fsPromises.rename(tempFile, filePath);
  } catch (err) {
    try {
      await fsPromises.unlink(tempFile);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

export async function atomicWriteText(filePath: string, text: string): Promise<void> {
  const previous = writeChains.get(filePath) || Promise.resolve();
  const current = previous.catch(() => {}).then(() => writeTextNow(filePath, text));
  writeChains.set(filePath, current);
  try {
    await current;
  } finally {
    if (writeChains.get(filePath) === current) {
      writeChains.delete(filePath);
    }
  }
}

export async function atomicWriteJson(filePath: string, data: any): Promise<void> {
  await atomicWriteText(filePath, JSON.stringify(data));
}

export function hasPendingWrites(): boolean {
  return writeChains.size > 0;
}

/** Resolves once no writes are pending, or after `timeoutMs` so a stuck disk can't block quitting. */
export async function drainPendingWrites(timeoutMs: number): Promise<void> {
  const drain = async () => {
    while (writeChains.size > 0) {
      await Promise.allSettled(writeChains.values());
    }
  };
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  await Promise.race([drain(), timeout]);
  clearTimeout(timer);
}

// Temp files normally live for milliseconds. The age check keeps cleanup from
// deleting one that another running instance is still writing.
const STALE_TEMP_FILE_AGE_MS = 60_000;

/** Deletes temp files that an interrupted write left next to the given store files. */
export async function removeStaleTempFiles(filePaths: string[]): Promise<void> {
  for (const filePath of filePaths) {
    const dir = path.dirname(filePath);
    const prefix = `${path.basename(filePath)}.`;
    const names = await fsPromises.readdir(dir).catch(() => [] as string[]);
    for (const name of names) {
      if (!name.startsWith(prefix) || !/^(\d+\.\d+\.)?tmp$/.test(name.slice(prefix.length))) continue;
      const tempFile = path.join(dir, name);
      try {
        const { mtimeMs } = await fsPromises.stat(tempFile);
        if (Date.now() - mtimeMs > STALE_TEMP_FILE_AGE_MS) await fsPromises.unlink(tempFile);
      } catch {
        // Already gone or locked; the next startup tries again.
      }
    }
  }
}

export async function readJsonOrDefault<T = any>(filePath: string, defaultValue: T): Promise<T> {
  try {
    await fsPromises.access(filePath, fs.constants.F_OK);
    const raw = await fsPromises.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

export function makeStorePaths(baseDir: string) {
  return {
    game: path.join(baseDir, 'game-state.json'),
    stats: path.join(baseDir, 'stats.json'),
    achievements: path.join(baseDir, 'achievements.json'),
    preferences: path.join(baseDir, 'preferences.json'),
    seedPool: path.join(baseDir, 'seed-pool.json')
  };
}

export default {
  atomicWriteText,
  atomicWriteJson,
  hasPendingWrites,
  drainPendingWrites,
  removeStaleTempFiles,
  readJsonOrDefault,
  makeStorePaths
};
