import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { OutlineResult } from '../../ast/src/index.js';

const CACHE_VERSION = 'v0.2.1';
const MAX_ENTRIES = 2000;

export interface CachedOutlineEntry {
  mtimeMs: number;
  size: number;
  language: string;
  cachedAt: number;
  sourceTokens: number;
  sourceChars: number;
  result: {
    file: string;
    language: string;
    totalLines: number;
    imports: string[];
    symbols: Array<{
      kind: string;
      name: string;
      qualifiedName: string;
      signature: string;
      startLine: number;
      endLine: number;
      children: Array<{
        kind: string;
        name: string;
        qualifiedName: string;
        signature: string;
        startLine: number;
        endLine: number;
      }>;
    }>;
    formatted: string;
  };
}

interface CacheFile {
  version: string;
  entries: Record<string, CachedOutlineEntry>;
}

export function getCachePath(): string {
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'tkx', 'outline-cache.json');
}

export class OutlineCache {
  private readonly filePath: string;
  private entries: Record<string, CachedOutlineEntry> = {};
  private dirty = false;

  constructor(filePath = getCachePath()) {
    this.filePath = filePath;
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CacheFile>;
      if (parsed.version !== CACHE_VERSION || !parsed.entries || typeof parsed.entries !== 'object') {
        this.entries = {};
        return;
      }
      this.entries = parsed.entries;
    } catch {
      this.entries = {};
    }
  }

  get(absPath: string, mtimeMs: number, size: number, language: string): CachedOutlineEntry | null {
    const entry = this.entries[absPath];
    if (!entry) return null;
    if (entry.mtimeMs !== mtimeMs || entry.size !== size || entry.language !== language) {
      return null;
    }
    entry.cachedAt = Date.now();
    return entry;
  }

  set(
    absPath: string,
    mtimeMs: number,
    size: number,
    language: string,
    res: OutlineResult,
    sourceTokens: number,
    sourceChars: number
  ): void {
    this.entries[absPath] = {
      mtimeMs,
      size,
      language,
      cachedAt: Date.now(),
      sourceTokens,
      sourceChars,
      result: {
        file: res.file,
        language: res.language,
        totalLines: res.totalLines,
        imports: res.imports,
        symbols: res.symbols.map((s) => ({
          kind: s.kind,
          name: s.name,
          qualifiedName: s.qualifiedName,
          signature: s.signature,
          startLine: s.startLine,
          endLine: s.endLine,
          children: s.children.map((c) => ({
            kind: c.kind,
            name: c.name,
            qualifiedName: c.qualifiedName,
            signature: c.signature,
            startLine: c.startLine,
            endLine: c.endLine,
          })),
        })),
        formatted: res.formatted,
      },
    };
    this.dirty = true;
  }

  save(): void {
    if (!this.dirty) return;
    try {
      const keys = Object.keys(this.entries);
      if (keys.length > MAX_ENTRIES) {
        const sorted = keys.sort((a, b) => this.entries[a].cachedAt - this.entries[b].cachedAt);
        const removeCount = keys.length - MAX_ENTRIES;
        for (let i = 0; i < removeCount; i++) {
          delete this.entries[sorted[i]];
        }
      }
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const payload: CacheFile = { version: CACHE_VERSION, entries: this.entries };
      fs.writeFileSync(this.filePath, JSON.stringify(payload), 'utf8');
      this.dirty = false;
    } catch {
      // Never fail CLI because cache directory is read-only.
    }
  }

  stats(): { path: string; entries: number; bytes: number; version: string } {
    const entries = Object.keys(this.entries).length;
    let bytes = 0;
    try {
      if (fs.existsSync(this.filePath)) bytes = fs.statSync(this.filePath).size;
    } catch {
      bytes = 0;
    }
    return { path: this.filePath, entries, bytes, version: CACHE_VERSION };
  }

  clear(): { path: string; removedEntries: number } {
    const removedEntries = Object.keys(this.entries).length;
    this.entries = {};
    this.dirty = false;
    try {
      if (fs.existsSync(this.filePath)) fs.unlinkSync(this.filePath);
    } catch {
      // Ignore unlink errors.
    }
    return { path: this.filePath, removedEntries };
  }
}
