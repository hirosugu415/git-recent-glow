# Git Recent Glow

**Make recently changed files glow in the Explorer.**

Git Recent Glow colors file names in the Explorer by how recently they were committed. Files you worked on this week are vivid aqua; they fade toward white as they age (never darker than normal text); anything older than five weeks keeps its normal color. Folders take the average color of the files inside, so you can tell at a glance where the recent work is.

[日本語の説明はこちら (Japanese)](README.ja.md)

## Features

- **Freshness colors for files**: 4 levels based on each file's last commit.

  | Last commit | Level |
  |---|---|
  | Within 1 week, or uncommitted changes / new files | vivid aqua |
  | 1–2 weeks ago | light aqua |
  | 2–3 weeks ago | pale aqua |
  | 3–5 weeks ago | white |
  | 5+ weeks ago | no color |

- **Sparkle for the newest files**: files in the newest level get a ✦ badge on the right (`gitRecentGlow.sparkle` to turn it off).
- **Folder colors**: each folder gets the average level of the colored files inside it (or the newest one, if you prefer).
- **Tooltips**: hover a file to see `Last change: 3 days ago (11/28/2026)`.
- **Live palette picker**: run **Git Recent Glow: Pick a Palette** and move through the list with ↑↓; the Explorer recolors as you go. Enter applies, Esc reverts.
- **Light and dark themes**: on light themes, files fade toward normal dark text instead of white, picked automatically.
- **Lightweight**: three git commands per refresh, debounced. Refreshes on save, commit, branch switch, and every 10 minutes.

## Palettes

| Name | Colors |
|---|---|
| Aqua (default) | vivid aqua → white |
| Periwinkle | vivid blue-violet → white |
| Lavender | vivid lavender → white |
| Sakura | vivid pink → white |
| Custom | your own `old` / `new` colors |

For a custom palette, pick **Custom** in the palette picker (it opens `settings.json`), then edit:

```jsonc
"gitRecentGlow.palette": "custom",
"gitRecentGlow.customColors": { "old": "#FFFFFF", "new": "#22CCFF" }
```

The two levels in between are interpolated in the OKLab color space, so the middle colors stay clean. Changes apply as soon as you save.

## Settings

| Setting | Default | Description |
|---|---|---|
| `gitRecentGlow.enabled` | `true` | Turn the coloring on or off |
| `gitRecentGlow.folderColor` | `average` | `average` = average of the files inside, `newest` = newest file inside, `off` = no folder colors |
| `gitRecentGlow.sparkle` | `true` | Show a ✦ badge on the newest files |
| `gitRecentGlow.palette` | `aqua` | `aqua` / `periwinkle` / `lavender` / `sakura` / `custom` |
| `gitRecentGlow.customColors` | `{ "old": "#FFFFFF", "new": "#22CCFF" }` | Colors for the `custom` palette |

You can also override individual levels with `workbench.colorCustomizations` (`gitRecentGlow.level1` = white … `gitRecentGlow.level4` = vivid).

## Things to know

- **The palette is stored in your user settings.** File decorations can only use color IDs declared by the extension, so choosing a non-default palette writes `gitRecentGlow.level1`–`gitRecentGlow.level4` into your user `workbench.colorCustomizations`. Switching back to Aqua removes them. Nothing else in your settings is touched.
- **Git's own colors.** The built-in Git extension also colors modified (yellow) and untracked (green) files. When both apply to the same file, VS Code shows only one color, and which one wins depends on activation order. To see only Git Recent Glow's colors, set `"git.decorations.enabled": false` (this also hides Git's `M` / `U` badges).
- **Only the first workspace folder** is used in multi-root workspaces.
- **Repositories where `.git` is a file** (worktrees, submodules) are colored, but commits are only picked up on save or on the 10-minute refresh.

## Requirements

- Git on your `PATH`
- VS Code 1.85 or later

## License

[MIT](LICENSE)
