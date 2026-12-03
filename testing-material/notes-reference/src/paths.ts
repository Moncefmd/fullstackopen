import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';

function isWithinBase(realBase: string, realTarget: string): boolean {
  const rel = path.relative(realBase, realTarget);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

export function resolveSafeDataPath(baseDir: string, targetPath: string): string {
  const realBase = realpathSync(baseDir);
  const candidate = path.resolve(realBase, targetPath);

  if (!isWithinBase(realBase, candidate) || path.relative(realBase, candidate) === '') {
    throw new Error(`Path escapes allowed data directory: ${targetPath}`);
  }

  let ancestor = path.dirname(candidate);
  while (!existsSync(ancestor)) {
    const next = path.dirname(ancestor);
    if (next === ancestor) break;
    ancestor = next;
  }
  const realAncestor = realpathSync(ancestor);
  if (!isWithinBase(realBase, realAncestor)) {
    throw new Error(`Parent symlink escapes allowed data directory: ${targetPath}`);
  }

  let candidateLstat: ReturnType<typeof lstatSync> | undefined;
  try {
    candidateLstat = lstatSync(candidate);
  } catch (err) {
    if (!(err instanceof Error && 'code' in err && err.code === 'ENOENT')) {
      throw err;
    }
  }

  if (existsSync(candidate)) {
    const realCandidate = realpathSync(candidate);
    if (!isWithinBase(realBase, realCandidate) || path.relative(realBase, realCandidate) === '') {
      throw new Error(`Symlink escapes allowed data directory: ${targetPath}`);
    }
  } else if (candidateLstat?.isSymbolicLink()) {
    throw new Error(`Symlink escapes or is broken in allowed data directory: ${targetPath}`);
  }

  return candidate;
}

export function loadJsonOrEmpty<T>(filePath: string, schema: z.ZodType<T>, fallback: T): T {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === 'ENOENT') {
      return fallback;
    }
    throw err;
  }

  const parsed: unknown = JSON.parse(raw);
  return schema.parse(parsed);
}

export function saveJson<T>(filePath: string, schema: z.ZodType<T>, value: T): void {
  const validated = schema.parse(value);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
}
