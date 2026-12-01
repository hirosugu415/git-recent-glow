// Serializes writes to user settings (workbench.colorCustomizations).
// Rapid palette previews would otherwise overwrite each other.
import * as vscode from 'vscode';

type Obj = Record<string, unknown>;

let queue: Promise<void> = Promise.resolve();
const latest = new Map<string, number>(); // tag → latest request id
let seq = 0;

/**
 * Rewrite section.key (user settings) with mutate.
 * Consecutive requests with the same tag collapse into the last one; nothing is written if unchanged.
 */
export function updateGlobal(section: string, key: string, tag: string, mutate: (cur: Obj) => Obj): Promise<void> {
  const id = ++seq;
  latest.set(tag, id);
  queue = queue.then(async () => {
    if (latest.get(tag) !== id) { return; } // a newer request exists
    const cfg = vscode.workspace.getConfiguration(section);
    const before = cfg.inspect<Obj>(key)?.globalValue ?? {};
    const next = mutate(structuredClone(before));
    if (JSON.stringify(next) === JSON.stringify(before)) { return; }
    await cfg.update(key, Object.keys(next).length ? next : undefined, vscode.ConfigurationTarget.Global);
  }).catch(e => { void vscode.window.showErrorMessage(`${vscode.l10n.t('Git Recent Glow: could not write settings: {0}', String(e))}`); });
  return queue;
}

/** Overwrite `keys` in obj from values (or delete them when values is undefined) */
export function setKeys(obj: Obj, values: Obj | undefined, keys: string[]): Obj {
  for (const k of keys) {
    if (values && values[k] !== undefined) { obj[k] = values[k]; } else { delete obj[k]; }
  }
  return obj;
}
