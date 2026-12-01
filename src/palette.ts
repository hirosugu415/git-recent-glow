// Palette switching.
// File decorations can only use color IDs registered in package.json (ThemeColor), so the palette is applied by
// writing those IDs into the user's workbench.colorCustomizations, which takes effect immediately.
import * as vscode from 'vscode';
import { DEFAULT_PRESET, Ends, LEVELS, PRESETS, colorId, gradient } from './colors';
import { setKeys, updateGlobal } from './settings';

const CUSTOM = 'custom';
const KEYS = Array.from({ length: LEVELS }, (_, i) => colorId(i));

function isLightTheme(): boolean {
  const k = vscode.window.activeColorTheme.kind;
  return k === vscode.ColorThemeKind.Light || k === vscode.ColorThemeKind.HighContrastLight;
}

function endsFor(name: string): Ends {
  if (name === CUSTOM) {
    const c = vscode.workspace.getConfiguration('gitRecentGlow').get<Partial<Ends>>('customColors') ?? {};
    const d = PRESETS[DEFAULT_PRESET][isLightTheme() ? 'light' : 'dark'];
    return { old: c.old ?? d.old, new: c.new ?? d.new };
  }
  const p = PRESETS[name] ?? PRESETS[DEFAULT_PRESET];
  return isLightTheme() ? p.light : p.dark;
}

function currentName(): string {
  return vscode.workspace.getConfiguration('gitRecentGlow').get<string>('palette', DEFAULT_PRESET);
}

/** Apply a palette. The default palette removes our keys so package.json defaults apply again */
export function applyPalette(name = currentName()): Promise<void> {
  const e = endsFor(name);
  const colors = gradient(e.old, e.new);
  const values = Object.fromEntries(KEYS.map((k, i) => [k, colors[i]]));
  return updateGlobal('workbench', 'colorCustomizations', 'palette',
    cur => setKeys(cur, name === DEFAULT_PRESET ? undefined : values, KEYS));
}

/** Pick a palette in a QuickPick. Moving the cursor previews it live */
export async function pickPalette(): Promise<void> {
  const original = currentName();
  type Item = vscode.QuickPickItem & { name: string };
  const items: Item[] = [
    ...Object.entries(PRESETS).map(([name, p]) => ({ name, label: p.label, description: vscode.l10n.t(p.description) })),
    { name: CUSTOM, label: vscode.l10n.t('Custom'), description: vscode.l10n.t('Use the "old" / "new" colors in the gitRecentGlow.customColors setting') },
  ];
  for (const it of items) { if (it.name === original) { it.label = `$(check) ${it.label}`; } }

  const qp = vscode.window.createQuickPick<Item>();
  qp.title = vscode.l10n.t('Git Recent Glow: Pick a palette (↑↓ to preview, Enter to apply, Esc to cancel)');
  qp.items = items;
  qp.activeItems = items.filter(i => i.name === original);

  let accepted = false;
  qp.onDidChangeActive(([it]) => { if (it) { void applyPalette(it.name); } });
  qp.onDidAccept(async () => {
    const it = qp.activeItems[0];
    accepted = true;
    qp.hide();
    if (!it) { return; }
    await vscode.workspace.getConfiguration('gitRecentGlow').update('palette', it.name, vscode.ConfigurationTarget.Global);
    await applyPalette(it.name);
    if (it.name === CUSTOM) { void vscode.commands.executeCommand('workbench.action.openSettingsJson'); }
  });
  qp.onDidHide(() => {
    if (!accepted) { void applyPalette(original); }
    qp.dispose();
  });
  qp.show();
}
