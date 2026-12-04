# ttf-explorer v1.0 Architecture Blueprint

## 1. Current Audit Findings (v0.1.1 Preview)
- Custom editor selector only registers `*.ttf` and `package.json` still marks preview status.
- Uses `fonteditor-core` with fixed pagination (`glyphPageSize: 100`), no virtual scrolling for CJK fonts (20k-65k+ glyphs), no Unicode Block sidebar, no Bezier control-point / metrics-line inspector, no variable font axis controls, no OpenType feature toggles, and no OpenType table inspector.

## 2. Target Architecture (v1.0 General Availability)
- **Multi-Format Font Engine**: Support `.ttf`, `.otf` (CFF/CFF2), `.woff`, `.woff2` (WASM decompression), and `.ttc` (TrueType Collection face switcher).
- **Shared Shell Integration**: Reuse `@winse/data-viewer/shell` for consistent VS Code Dark/Light theme syncing, toolbar, SplitPane, i18n, and status bar.
- **Virtualized CJK Glyph Grid & Unicode Block Navigation**:
  - Virtualized viewport grid rendering visible glyph cells on demand (smoothly handling 20k-65k+ CJK glyphs).
  - Search by character, Unicode code point (`U+4E2D` / `4E2D`), glyph name, or glyph ID (`#123`).
  - Unicode Block sidebar filter (Basic Latin, CJK Unified Ideographs, Punctuation, Private Use Area / IconFont PUA, etc.) with glyph counts per block.
- **Interactive Glyph Inspector**:
  - Zoomable vector canvas overlaying metric guides: **Baseline, Ascender, Descender, Cap Height, x-Height, Advance Width, LSB/RSB**.
  - Toggleable contour indices and **On-curve (filled) / Off-curve (hollow)** Bezier control points.
  - One-click developer export: clean `<svg>`, `<path d="...">`, CSS `content: "\e601"`, HTML entity `&#xe601;`, Unicode escape.
- **Enhanced Text Preview, Waterfall & OpenType/Variable Debugging**:
  - Custom multi-line input + presets (English Pangram, Chinese typography sample, coding ligatures `!== === => ->`), plus 12px-72px Waterfall mode.
  - Variable font `fvar` axis sliders (`wght`, `wdth`, `opsz`, `slnt`, custom axes).
  - OpenType feature toggles (`liga`, `calt`, `tnum`, `smcp`, `kern`).
- **Font Info & OpenType Tables Panel**:
  - Complete `name` table metadata, global metrics (`unitsPerEm`, etc.), file size, and script/block coverage summary.
  - Raw OpenType table directory (`cmap`, `head`, `hhea`, `OS/2`, `GSUB`, `GPOS`, `kern`, `fvar`, etc.) with Tag, Checksum, Offset, Length, plus one-click `@font-face` CSS snippet generator.

## 3. Verification Matrix
- Vitest unit tests for TTF/OTF/WOFF/WOFF2 parsing, OpenType table directory extraction, Unicode Block classification, `fvar` axis parsing, and SVG/`@font-face` code generation.
- Webview sandbox + headless Chromium Dark/Light visual regression screenshots.
