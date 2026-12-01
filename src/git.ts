// Running git and parsing its output. No dependency on vscode, so it can be tested with plain Node.
import { execFile } from 'child_process';
import * as path from 'path';

const MAX_BUFFER = 64 * 1024 * 1024;

export function runGit(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    // core.quotePath=false: keep non-ASCII file names as-is instead of "\346\227..." escapes
    execFile('git', ['-c', 'core.quotePath=false', ...args], { cwd, maxBuffer: MAX_BUFFER }, (err, stdout, stderr) => {
      if (err) { reject(new Error((stderr || err.message).trim())); } else { resolve(stdout); }
    });
  });
}

/** Absolute path of the repository root, or undefined if not inside a git repository */
export async function getRepoRoot(cwd: string): Promise<string | undefined> {
  try {
    return path.resolve((await runGit(cwd, ['rev-parse', '--show-toplevel'])).trim());
  } catch {
    return undefined;
  }
}

/** `git log --name-only --format=%x01%ct -z` → last commit time per file (repo-relative path) */
export function parseLastModified(output: string): Map<string, number> {
  const result = new Map<string, number>();
  let time = 0;
  for (const raw of output.split('\0')) {
    if (raw.startsWith('\x01')) { time = Number(raw.slice(1)); continue; }
    const file = raw.replace(/^\n+/, '');
    // git log is newest-first, so the first time a file appears is its latest change
    if (file && !result.has(file)) { result.set(file, time); }
  }
  return result;
}

/** `git status --porcelain=v1 -z` → modified / new files (repo-relative paths) */
export function parseStatus(output: string): string[] {
  const files: string[] = [];
  const parts = output.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i];
    if (e.length < 4) { continue; }
    const xy = e.slice(0, 2);
    if (xy === '!!') { continue; }
    if (!xy.includes('D')) { files.push(e.slice(3)); } // deleted files are not shown anyway
    if (xy[0] === 'R' || xy[0] === 'C') { i++; }       // renames/copies are followed by the original path
  }
  return files;
}

export interface Recency {
  lastCommit: Map<string, number>; // absolute path → last commit time (only within `days`)
  tracked: Set<string>;            // tracked files (absolute paths)
  dirty: Set<string>;              // files with uncommitted changes, or untracked new files (absolute paths)
}

export async function getRecency(root: string, days: number): Promise<Recency> {
  const abs = (rel: string) => path.join(root, rel);
  const [log, ls, status] = await Promise.all([
    runGit(root, ['log', `--since=${days} days ago`, '--name-only', '--format=%x01%ct', '-z']).catch(() => ''),
    runGit(root, ['ls-files', '-z']).catch(() => ''),
    runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']).catch(() => ''),
  ]);
  const lastCommit = new Map<string, number>();
  for (const [rel, t] of parseLastModified(log)) { lastCommit.set(abs(rel), t); }
  return {
    lastCommit,
    tracked: new Set(ls.split('\0').filter(Boolean).map(abs)),
    dirty: new Set(parseStatus(status).map(abs)),
  };
}
