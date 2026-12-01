// Colors file names in the Explorer by freshness:
// recently committed (or uncommitted) files are vivid, older ones fade to white, and folders get the average.
import * as vscode from 'vscode';
import * as path from 'path';
import { LEVELS, LIMIT_DAYS, colorId, levelOf } from './colors';
import { getRecency } from './git';

export type FolderColor = 'average' | 'newest' | 'off';

/** On Windows the drive-letter case can differ, so normalize before comparing */
function key(fsPath: string): string {
  const p = path.normalize(fsPath);
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

function levelName(level: number): string {
  return [
    vscode.l10n.t('white (3–5 weeks ago)'),
    vscode.l10n.t('pale (2–3 weeks ago)'),
    vscode.l10n.t('light (1–2 weeks ago)'),
    vscode.l10n.t('vivid (within a week)'),
  ][level];
}

export function formatAgo(sec: number): string {
  if (sec < 3600) { return vscode.l10n.t('{0} min ago', Math.max(1, Math.floor(sec / 60))); }
  if (sec < 86400) { return vscode.l10n.t('{0} h ago', Math.floor(sec / 3600)); }
  return vscode.l10n.t('{0} days ago', Math.floor(sec / 86400));
}

export class FreshnessDecorationProvider implements vscode.FileDecorationProvider, vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this.emitter.event;

  private enabled = true;
  private generation = 0;
  private lastCommit = new Map<string, number>();
  private dirty = new Set<string>();
  private folders = new Map<string, { level: number; files: number }>();
  private folderMode: FolderColor = 'average';
  private sparkle = true;

  constructor(private readonly root: string) {}

  async refresh(): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('gitRecentGlow');
    const gen = ++this.generation;
    this.enabled = cfg.get<boolean>('enabled', true);
    this.folderMode = cfg.get<FolderColor>('folderColor', 'average');
    this.sparkle = cfg.get<boolean>('sparkle', true);

    if (this.enabled) {
      const r = await getRecency(this.root, LIMIT_DAYS);
      if (gen !== this.generation) { return; } // a newer refresh is running
      // git log also lists files deleted during the period, so keep only files that exist now
      const exists = new Set([...r.tracked, ...r.dirty].map(key));
      this.lastCommit = new Map([...r.lastCommit].map(([p, t]) => [key(p), t] as [string, number]).filter(([k]) => exists.has(k)));
      this.dirty = new Set([...r.dirty].map(key));
    } else {
      this.lastCommit = new Map();
      this.dirty = new Set();
    }
    this.folders = this.aggregateFolders();
    this.emitter.fire(undefined); // undefined = ask VS Code to re-query every file
  }

  /** Level of a file, or undefined if it gets no color */
  private fileLevel(k: string): number | undefined {
    if (this.dirty.has(k)) { return LEVELS - 1; }
    const t = this.lastCommit.get(k);
    return t === undefined ? undefined : levelOf(Date.now() / 1000 - t);
  }

  /** Roll each colored file's level up into its parent folders (up to the repository root) */
  private aggregateFolders(): Map<string, { level: number; files: number }> {
    const result = new Map<string, { level: number; files: number }>();
    if (this.folderMode === 'off') { return result; }
    const rootKey = key(this.root);
    const acc = new Map<string, { sum: number; max: number; files: number }>();
    for (const f of new Set([...this.lastCommit.keys(), ...this.dirty])) {
      const level = this.fileLevel(f);
      if (level === undefined) { continue; }
      for (let dir = path.dirname(f); dir.length > rootKey.length && dir.startsWith(rootKey); dir = path.dirname(dir)) {
        const a = acc.get(dir) ?? { sum: 0, max: -1, files: 0 };
        a.sum += level; a.max = Math.max(a.max, level); a.files++;
        acc.set(dir, a);
      }
    }
    for (const [dir, a] of acc) {
      result.set(dir, { level: this.folderMode === 'newest' ? a.max : Math.round(a.sum / a.files), files: a.files });
    }
    return result;
  }

  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (uri.scheme !== 'file' || !this.enabled) { return undefined; }
    const k = key(uri.fsPath);
    let deco: vscode.FileDecoration | undefined;

    const folder = this.folders.get(k);
    if (folder) {
      const tooltip = this.folderMode === 'newest'
        ? vscode.l10n.t('Newest of {0} colored files: {1}', folder.files, levelName(folder.level))
        : vscode.l10n.t('Average of {0} colored files: {1}', folder.files, levelName(folder.level));
      deco = new vscode.FileDecoration(undefined, tooltip, new vscode.ThemeColor(colorId(folder.level)));
    } else if (this.dirty.has(k)) {
      deco = new vscode.FileDecoration(this.badge(LEVELS - 1), vscode.l10n.t('Uncommitted changes'), new vscode.ThemeColor(colorId(LEVELS - 1)));
    } else {
      const t = this.lastCommit.get(k);
      const level = t === undefined ? undefined : levelOf(Date.now() / 1000 - t);
      if (t === undefined || level === undefined) { return undefined; } // older than 5 weeks, or ignored
      const tooltip = vscode.l10n.t('Last change: {0} ({1})', formatAgo(Date.now() / 1000 - t), new Date(t * 1000).toLocaleDateString());
      deco = new vscode.FileDecoration(this.badge(level), tooltip, new vscode.ThemeColor(colorId(level)));
    }
    deco.propagate = false; // we color folders ourselves
    return deco;
  }

  /** A sparkle on the right of the newest files (files only, not folders) */
  private badge(level: number): string | undefined {
    return this.sparkle && level === LEVELS - 1 ? '✦' : undefined;
  }

  dispose(): void { this.emitter.dispose(); }
}
