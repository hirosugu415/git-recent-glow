// Color presets and gradient math. No dependency on vscode, so it can be tested with plain Node.

/** Number of freshness levels: 0 = oldest (white) … LEVELS-1 = newest (most vivid) */
export const LEVELS = 4;
/** Files whose last commit is older than this get no color */
export const LIMIT_DAYS = 35;
/** Upper bound (days) of each level, from newest to oldest */
const STEPS_DAYS = [7, 14, 21, LIMIT_DAYS];

export interface Ends { old: string; new: string; }
export interface Preset {
  label: string;
  description: string;
  dark: Ends;   // dark & high-contrast themes
  light: Ends;  // light themes (darker colors so they stay readable on white)
}

// Newest = vivid color, fading toward plain text color as files age (never darker than normal text).
// Dark themes fade to white; light themes fade to near-black text, so old files stay readable either way.
// Avoid the Git extension's colors (yellow = modified, green = untracked, red = deleted).
const OLD = { dark: '#FFFFFF', light: '#24292F' };
export const PRESETS: Record<string, Preset> = {
  aqua: {
    label: 'Aqua', description: 'vivid aqua → white',
    dark: { old: OLD.dark, new: '#22CCFF' }, light: { old: OLD.light, new: '#0077D9' },
  },
  periwinkle: {
    label: 'Periwinkle', description: 'vivid blue-violet → white',
    dark: { old: OLD.dark, new: '#7F96FF' }, light: { old: OLD.light, new: '#3F51D9' },
  },
  lavender: {
    label: 'Lavender', description: 'vivid lavender → white',
    dark: { old: OLD.dark, new: '#B57BFF' }, light: { old: OLD.light, new: '#7A2BD6' },
  },
  sakura: {
    label: 'Sakura', description: 'vivid pink → white',
    dark: { old: OLD.dark, new: '#FF6FB5' }, light: { old: OLD.light, new: '#C2186B' },
  },
};
export const DEFAULT_PRESET = 'aqua';

/** Last-commit age (seconds) → level (0 = faded/white … LEVELS-1 = vivid). undefined if older than LIMIT_DAYS */
export function levelOf(ageSec: number): number | undefined {
  const days = ageSec / 86400;
  const i = STEPS_DAYS.findIndex(limit => days < limit);
  return i < 0 ? undefined : LEVELS - 1 - i;
}

export function colorId(level: number): string {
  return `gitRecentGlow.level${level + 1}`;
}

// ---- Color math (interpolating in OKLab keeps the middle colors clean instead of muddy) ----

type RGB = [number, number, number];

export function parseHex(hex: string): RGB | undefined {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) { return undefined; }
  let h = m[1];
  if (h.length === 3) { h = h.split('').map(c => c + c).join(''); }
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function toHex(rgb: RGB): string {
  return '#' + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const toLinear = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLinear = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklab([r, g, b]: RGB): RGB {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function oklabToRgb([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  ];
}

/** n colors from `from` to `to` (both ends included) */
export function gradient(from: string, to: string, n = LEVELS): string[] {
  const a = rgbToOklab(parseHex(from) ?? [128, 128, 128]);
  const b = rgbToOklab(parseHex(to) ?? [128, 128, 128]);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    return toHex(oklabToRgb([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t) as RGB));
  });
}
