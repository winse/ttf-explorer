# Font Explorer (TTF / OTF / WOFF / WOFF2 / TTC)

<div align="center">

![TTF Explorer](images/logo.png)

A professional VS Code Studio Workbench for inspecting `.ttf`, `.otf`, `.woff`, `.woff2`, and `.ttc` font files—featuring a 3-zone resizable layout, Unicode block browser, Bezier metrics inspector, live OpenType/Variable Font waterfall preview, and full clipboard + undo/redo support.

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/winse.ttf-explorer?label=VS%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=winse.ttf-explorer)
[![Open VSX](https://img.shields.io/open-vsx/v/winse/ttf-explorer?label=Open%20VSX)](https://open-vsx.org/extension/winse/ttf-explorer)

![UI Preview](images/ui.png)

</div>

## Features

- **Multi-Format Font Support**: Inspect `.ttf`, `.otf`, `.woff`, `.woff2`, and multi-face `.ttc` font collections directly in VS Code with face switching.
- **3-Zone Resizable & Collapsible Studio Workbench**:
  - **Left Sidebar (Unicode Blocks & Search)**: Resizable and collapsible sidebar with Unicode block filtering and instant search by character, codepoint (`U+E001`), or glyph name.
  - **Center Canvas (Glyph Grid + Bottom Waterfall Drawer)**: Paginated glyph thumbnail grid paired with a resizable, collapsible bottom **Waterfall & OpenType Preview** drawer supporting presets (English, 中文排印样张, Coding Ligatures), OpenType feature toggles (`liga`, `calt`, `tnum`, `smcp`, `kern`), Variable Font axis sliders, and live `@font-face` rendering (including IconFont PUA characters right inside the sample `<textarea>`).
  - **Right Dock (Inspector, Font Info & OpenType Tables)**: Resizable, collapsible right dock with accordion sections for **Glyph Inspector** (Metrics & Bezier control points, Quick Copy for `Char`, `SVG`, `<path>`, `CSS`, `HTML`, `U+XXXX`), **Font Info**, and **OpenType Tables & `@font-face` CSS**.
- **Full Copy / Paste / Undo / Redo**:
  - **Global Custom Host-RPC Right-Click Menus**: Replaces VS Code's native Webview context menu everywhere with reliable Extension Host clipboard RPC:
    - *Glyph Cards*: Copy Character (including PUA IconFont literal characters), Unicode (`U+XXXX`), CSS (`\xxxx`), HTML Entity, Escape (`\uXXXX`), SVG, `<path>`, Append to Waterfall, or Paste to Locate / Preview.
    - *Search & Waterfall Inputs*: `Undo`, `Redo`, `Cut`, `Copy`, `Paste`, `Select All`, plus **Insert Selected Glyph** directly at the cursor in the Waterfall editor.
    - *Canvas / Inspector*: Copy Selection, Copy Selected Glyph, or Paste to Locate / Preview.
  - **Smart Canvas Paste (`Ctrl/Cmd+V`)**: Automatically detects single characters, `U+XXXX` / `\uXXXX` / `&#xXXXX;` codepoints, or `#index` to jump straight to that glyph, or pastes multi-character strings directly into the Waterfall preview.
  - **Two-Stage Undo / Redo**: Native text Undo/Redo (`Ctrl/Cmd+Z` / `Ctrl/Cmd+Y`) while editing inside search or Waterfall inputs; 50-step Explorer Undo/Redo (`Ctrl/Cmd+Z/Y` or topbar `↶ / ↷`) for committed searches, block switches, glyph selections, OpenType toggles, variable axes, and Waterfall edits.
- **VS Code Theme & Language Aware**: Automatic Blueprint 6 light/dark theme sync and instant English / 中文 UI switching.

Parsing is powered by [fonteditor-core](https://github.com/kekee000/fonteditor-core), sharing `@winse/data-viewer/shell` with Parquet Explorer and Avro Explorer.

## Installation

### From VS Code Marketplace

1. Open VS Code and go to Extensions (`Ctrl+Shift+X`)
2. Search for `TTF Explorer` / `Font Explorer`
3. Click **Install**

### From VSIX

```bash
npm run pkg
code --install-extension ttf-explorer-1.1.0.vsix
```

## Usage

1. **Double-click** any `.ttf`, `.otf`, `.woff`, `.woff2`, or `.ttc` file in Explorer
2. Or **right-click** → **Open With…** → `TTF Explorer`
3. Or run Command Palette: `Open in TTF Explorer` (`ttf-explorer.open`)

## Settings

| Key | Default | Description |
| --- | --- | --- |
| `ttf-explorer.glyphPageSize` | `100` | Number of glyphs shown per page in the glyph grid (10–500) |

## Development

### Prerequisites

- Node.js 18+
- VS Code 1.78+
- npm

### Setup

```bash
git clone https://github.com/winse/data-viewer.git
git clone https://github.com/winse/ttf-explorer.git

cd data-viewer && npm install && npm run build
cd ../ttf-explorer && npm run setup
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run build:common` | Clean and build sibling `../data-viewer` library |
| `npm run setup` | Install dependencies and link local `../data-viewer` |
| `npm run setup:link` | Link local `../data-viewer` without reinstalling dependencies |
| `npm run compile` | Type-check and bundle extension + webview (dev) |
| `npm run compile:prod` | Type-check and minified production bundle |
| `npm run watch` | Watch TypeScript and esbuild |
| `npm run test:unit` | Run Vitest unit tests |
| `npm run pkg` | Clean, production build, and package `.vsix` |

### Project Structure

```text
data-viewer/                # Shared shell, history stack, edit router & Host RPC
ttf-explorer/
├── src/                    # Extension host (Node / TypeScript)
│   ├── commands/           # VS Code commands
│   ├── core/               # Font clipboard parser & SVG/CSS/HTML codegen
│   ├── webview/            # FontEditorProvider, WebviewManager, FontProcessor, messageHandler
│   └── extension.ts
├── webview/src/            # React 18 + Blueprint 6 Studio Workbench
│   ├── App.tsx             # 3-zone workbench & unified custom context menus
│   ├── components/         # GlyphInspector, WaterfallPreview, FontTablesPanel, etc.
│   └── hooks/              # useFontViewer
├── tests/                  # Vitest unit tests (font engine & clipboard)
└── esbuild.config.js       # Dual-bundle esbuild configuration
```

## License

MIT © winse
