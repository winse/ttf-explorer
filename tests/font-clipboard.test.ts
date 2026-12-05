import { describe, expect, it } from 'vitest';
import { formatDefaultGlyphCopy, parseFontPasteIntent } from '../src/core/fontClipboard';

describe('Font Explorer Smart Clipboard (Paste Intent & Default Glyph Copy)', () => {
  it('detects single characters (ASCII, CJK, Astral Emoji, PUA IconFont) as codepoint lookup', () => {
    expect(parseFontPasteIntent('A')).toEqual({ kind: 'codepoint', codePoint: 0x41 });
    expect(parseFontPasteIntent('中')).toEqual({ kind: 'codepoint', codePoint: 0x4e2d });
    expect(parseFontPasteIntent('🚀')).toEqual({ kind: 'codepoint', codePoint: 0x1f680 });
    expect(parseFontPasteIntent(String.fromCodePoint(0xe01a))).toEqual({
      kind: 'codepoint',
      codePoint: 0xe01a,
    });
  });

  it('detects U+XXXX, 0xXXXX, CSS \\e601, JS \\u4E2D, HTML &#xe601;, and #index', () => {
    expect(parseFontPasteIntent('U+E001')).toEqual({ kind: 'codepoint', codePoint: 0xe001 });
    expect(parseFontPasteIntent('0x4e2d')).toEqual({ kind: 'codepoint', codePoint: 0x4e2d });
    expect(parseFontPasteIntent('\\e601')).toEqual({ kind: 'codepoint', codePoint: 0xe601 });
    expect(parseFontPasteIntent('\\u4E2D')).toEqual({ kind: 'codepoint', codePoint: 0x4e2d });
    expect(parseFontPasteIntent('&#xe601;')).toEqual({ kind: 'codepoint', codePoint: 0xe601 });
    expect(parseFontPasteIntent('#42')).toEqual({ kind: 'glyphIndex', index: 42 });
  });

  it('routes multi-character text into Waterfall preview sample', () => {
    expect(parseFontPasteIntent('Hello Typography 123')).toEqual({
      kind: 'waterfallText',
      text: 'Hello Typography 123',
    });
  });

  it('formats standard characters, IconFont PUA glyphs, control chars, and unmapped glyphs on copy', () => {
    expect(formatDefaultGlyphCopy({ index: 1, name: 'A', unicode: [0x41], svgPath: 'M0 0' }).text).toBe('A');
    expect(formatDefaultGlyphCopy({ index: 2, name: 'icon', unicode: [0xe001], svgPath: 'M0 0' })).toEqual({
      text: String.fromCodePoint(0xe001),
      label: 'U+E001 (icon)',
    });
    expect(formatDefaultGlyphCopy({ index: 3, name: 'ctrl', unicode: [0x09], svgPath: '' }).text).toBe('U+0009');
    expect(formatDefaultGlyphCopy({ index: 0, name: '.notdef', unicode: [], svgPath: 'M10 10Z' }).text).toBe('M10 10Z');
  });
});
