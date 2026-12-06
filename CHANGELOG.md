# Changelog

All notable changes to Font Explorer (`ttf-explorer`) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-06

### Added

- **Full Copy / Paste / Undo / Redo**:
  - Bidirectional Extension Host clipboard RPC (`clipboard.write` / `clipboard.read`) wired via `@winse/data-viewer/shell`.
  - 50-step Explorer Undo/Redo history stack (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, topbar `↶ / ↷` buttons) tracking glyph selections, Unicode block switches, committed searches, Waterfall sample text, OpenType feature toggles, and Variable Font axis changes.
  - Smart canvas Paste (`Ctrl/Cmd+V`): locates glyphs by character, `U+XXXX` / `\uXXXX` / `&#xXXXX;` codepoint, or `#index`, or pastes multi-character text into Waterfall preview.
  - Quick Copy `Char` button in `GlyphInspector` and literal character copying for Private Use Area (IconFont) glyphs.
- **Global Custom Host-RPC Right-Click Context Menus**:
  - Replaced VS Code's native Webview right-click menu across the entire workbench:
    - *Glyph Cards*: Copy Character, Unicode, CSS, HTML Entity, Escape, SVG, `<path>`, Append to Waterfall, Paste to Locate / Preview.
    - *Search & Waterfall Inputs*: `Undo`, `Redo`, `Cut`, `Copy`, `Paste`, `Select All`, and `Insert Selected Glyph` in Waterfall.
    - *Canvas / Inspector*: Copy Selection, Copy Selected Glyph, Paste to Locate / Preview.

### Fixed

- Separated native `<input>` / `<textarea>` editing Undo/Redo (preserving Chromium undo stack via `document.execCommand` and capture-phase `Ctrl/Cmd+Z/Y`) from Explorer-level Undo/Redo (committing on `Enter`/`Ctrl+Enter`/blur).
- Synchronously initialized `VscodeRpcClient` via `useMemo` so first-render clipboard actions always reach Extension Host RPC.
- Applied live `@font-face` fallback font to the Waterfall `<textarea>` so pasted IconFont PUA characters render visibly inside the editor box.

## [1.0.0] - 2026-12-04

### Added

- **3-Zone Studio Workbench Redesign** (matching Parquet & Avro Explorer):
  - Removed top tabs in favor of a single-canvas layout with resizable & collapsible Left Unicode Blocks sidebar, Center Glyph Grid + Bottom Waterfall & OpenType Preview drawer, and Right Glyph Inspector / Font Info / OpenType Tables dock.
  - Multi-format support for `.ttf`, `.otf`, `.woff`, `.woff2`, and multi-face `.ttc` collections.
  - English / 中文 UI switching and unified development scripts (`setup`, `setup:link`, `compile:prod`, `test:unit`, `pkg`).

## [0.1.0] - Initial Release

### Added

- Read-only `.ttf` font viewer with basic metadata, paginated glyph grid, SVG outline preview, and sample text preview.
