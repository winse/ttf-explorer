import { describe, expect, it } from 'vitest';
import * as path from 'path';
import {
  FontEngine,
  classifyUnicodeBlock,
  detectFontFormat,
} from '../src/core/FontEngine';
import {
  generateFontFaceCss,
  generateGlyphCssContent,
  generateGlyphHtmlEntity,
  generateGlyphSvg,
  generateUnicodeEscape,
} from '../src/core/fontCodegen';

const sampleTtf = path.resolve(
  __dirname,
  '../node_modules/@blueprintjs/icons/src/generated/16px/blueprint-icons-16.ttf',
);
const sampleWoff2 = path.resolve(
  __dirname,
  '../node_modules/@blueprintjs/icons/src/generated/16px/blueprint-icons-16.woff2',
);

describe('FontEngine v1.0 (Multi-Format TTF/WOFF2, OpenType Tables, Unicode Blocks, Codegen)', () => {
  it('parses TTF font with OpenType tables, PUA Unicode Block stats, and Bezier contours', async () => {
    const engine = new FontEngine();
    const { info, fontBase64 } = await engine.load(sampleTtf);
    expect(info.format).toBe('ttf');
    expect(info.glyphCount).toBeGreaterThan(100);
    expect(info.tables.length).toBeGreaterThan(5);
    expect(info.tables.some((t) => t.tag === 'cmap')).toBe(true);
    expect(info.unicodeBlocks.length).toBeGreaterThan(0);
    expect(fontBase64.length).toBeGreaterThan(1000);

    const page0 = engine.getGlyphSlice(0, 20);
    expect(page0.glyphs.length).toBe(20);
    const withContours = page0.glyphs.find((g) => g.contours.length > 0);
    expect(withContours).toBeDefined();
    expect(typeof withContours!.leftSideBearing).toBe('number');
  });

  it('decompresses and parses WOFF2 font seamlessly', async () => {
    const engine = new FontEngine();
    const { info } = await engine.load(sampleWoff2);
    expect(info.format).toBe('woff2');
    expect(info.glyphCount).toBeGreaterThan(100);
  });

  it('classifies CJK, Latin, and IconFont PUA Unicode blocks and generates SVG/@font-face code', () => {
    expect(classifyUnicodeBlock(0x4e2d).id).toBe('cjk-unified');
    expect(classifyUnicodeBlock(0xe601).id).toBe('pua');
    expect(detectFontFormat('font.otf', Buffer.from('OTTO\x00\x00'))).toBe('otf');

    const svg = generateGlyphSvg({ name: 'icon', unicode: [0xe601], svgPath: 'M0 0L100 100Z', advanceWidth: 1000 }, 1000, 800, -200);
    expect(svg).toContain('<svg');
    expect(svg).toContain('M0 0L100 100Z');
    expect(generateGlyphCssContent(0xe601)).toBe('content: "\\e601";');
    expect(generateGlyphHtmlEntity(0xe601)).toBe('&#xe601;');
    expect(generateUnicodeEscape(0x4e2d)).toBe('\\u4E2D');
    expect(generateFontFaceCss('MyFont', 'myfont.woff2', 'woff2')).toContain("format('woff2')");
  });
});
