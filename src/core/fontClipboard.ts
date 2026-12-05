export type FontPasteIntent =
  | { kind: 'codepoint'; codePoint: number }
  | { kind: 'glyphIndex'; index: number }
  | { kind: 'waterfallText'; text: string }
  | { kind: 'empty' };

/**
 * Classifies pasted text on the Font Explorer canvas:
 * - Hex codepoint (`U+4E2D`, `0x4E2D`, `\u4E2D`, `\e601`, `&#xe601;`) -> locate glyph by Unicode
 * - Glyph index (`#42`) -> locate glyph by index
 * - Single Unicode character (`中`, `A`, `🚀`, PUA icon `\uE01A`) -> locate glyph by codepoint
 * - Multi-character string -> populate Waterfall sample text
 */
export function parseFontPasteIntent(raw: string): FontPasteIntent {
  if (!raw) return { kind: 'empty' };
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };

  // #42 -> glyph index
  const idxMatch = trimmed.match(/^#(\d{1,6})$/);
  if (idxMatch) {
    return { kind: 'glyphIndex', index: parseInt(idxMatch[1], 10) };
  }

  // U+E001 / 0xE001 / \u4E2D / \u{1F680} / \e601 / &#xe601;
  const hexPatterns = [
    /^(?:U\+|0x)([0-9a-fA-F]{1,6})$/i,
    /^\\u\{([0-9a-fA-F]{1,6})\}$/i,
    /^\\u([0-9a-fA-F]{4})$/i,
    /^\\([0-9a-fA-F]{4,6});?$/i,
    /^&#x([0-9a-fA-F]{1,6});$/i,
  ];
  for (const pat of hexPatterns) {
    const m = trimmed.match(pat);
    if (m) {
      const cp = parseInt(m[1], 16);
      if (cp >= 0 && cp <= 0x10ffff) {
        return { kind: 'codepoint', codePoint: cp };
      }
    }
  }

  // Single code point character (handles Astral / Emoji / PUA IconFont cleanly via Array.from)
  const chars = Array.from(trimmed);
  if (chars.length === 1) {
    const cp = chars[0].codePointAt(0);
    if (cp !== undefined) {
      return { kind: 'codepoint', codePoint: cp };
    }
  }

  return { kind: 'waterfallText', text: raw };
}

/**
 * Formats the default Ctrl/Cmd+C payload for a selected glyph:
 * - Mapped printable/PUA character -> literal character (renders directly in Waterfall & editors)
 * - Non-printable C0/C1 control chars -> `U+XXXX` hex
 * - Unmapped glyph -> SVG `<path d="...">` (or `#index name`)
 */
export function formatDefaultGlyphCopy(glyph: {
  index: number;
  name: string;
  unicode: number[];
  svgPath: string;
}): { text: string; label: string } {
  const cp = glyph.unicode[0];
  if (cp !== undefined) {
    const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    // Non-printable C0/C1 control chars: copy U+XXXX hex
    if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) {
      return { text: hex, label: hex };
    }
    const ch = String.fromCodePoint(cp);
    const isPua = cp >= 0xe000 && cp <= 0xf8ff;
    return {
      text: ch,
      label: isPua ? `${hex} (${glyph.name})` : `"${ch}" (${hex})`,
    };
  }
  if (glyph.svgPath) {
    return { text: glyph.svgPath, label: `<path> (#${glyph.index})` };
  }
  return { text: `#${glyph.index} ${glyph.name}`, label: `#${glyph.index}` };
}
