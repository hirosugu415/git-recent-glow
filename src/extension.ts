import * as vscode from 'vscode';
import { getRepoRoot } from './git';
import { FreshnessDecorationProvider } from './decorations';
import { applyPalette, pickPalette } from './palette';

export async function activate(context: vscode.ExtensionContext) {
  // The palette works regardless of whether the folder is a repository
  context.subscriptions.push(
    vscode.commands.registerCommand('gitRecentGlow.pickPalette', pickPalette),
    vscode.window.onDidChangeActiveColorTheme(() => void applyPalette()), // dark ⇔ light
    vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('gitRecentGlow.palette') || e.affectsConfiguration('gitRecentGlow.customColors')) {
        void applyPalette();
      }
    }),
  );
  void applyPalette();

  // With multiple workspace folders, only the first one is used
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder || folder.uri.scheme !== 'file') { return; }
  const root = await getRepoRoot(folder.uri.fsPath);
  if (!root) { return; }

  const deco = new FreshnessDecorationProvider(root);
  context.subscriptions.push(deco, vscode.window.registerFileDecorationProvider(deco));

  // Debounce refreshes so bursts of events run git only once
  let timer: NodeJS.Timeout | undefined;
  const schedule = (delay = 1000) => {
    if (timer) { clearTimeout(timer); }
    timer = setTimeout(() => { timer = undefined; void deco.refresh(); }, delay);
  };
  // Levels shift as time passes, so also refresh every 10 minutes
  const tick = setInterval(() => schedule(0), 10 * 60_000);
  context.subscriptions.push({ dispose: () => { if (timer) { clearTimeout(timer); } clearInterval(tick); } });

  // Commits, branch switches, staging
  const gitDir = vscode.Uri.file(root + '/.git');
  for (const glob of ['HEAD', 'refs/**', 'packed-refs', 'index']) {
    const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(gitDir, glob));
    w.onDidChange(() => schedule()); w.onDidCreate(() => schedule()); w.onDidDelete(() => schedule());
    context.subscriptions.push(w);
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('gitRecentGlow.refresh', () => schedule(0)),
    vscode.workspace.onDidSaveTextDocument(() => schedule()), // saved file becomes "uncommitted" → bright
    vscode.workspace.onDidCreateFiles(() => schedule()),
    vscode.workspace.onDidDeleteFiles(() => schedule()),
    vscode.workspace.onDidRenameFiles(() => schedule()),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('gitRecentGlow')) { schedule(0); } }),
  );

  schedule(0);
}

export function deactivate() {}
