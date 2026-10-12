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
  readJsonOrDefault,
  makeStorePaths
};
