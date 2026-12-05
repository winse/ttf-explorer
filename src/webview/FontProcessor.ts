import { FontEngine } from '../core/FontEngine';
import { FontDataPayload, FontInfo, GlyphSummary } from '../types/font';

interface CachedEntry {
  engine: FontEngine;
  info: FontInfo;
  fontBase64: string;
  faceIndex: number;
}

export class FontProcessor {
  private cache = new Map<string, CachedEntry>();

  private async getOrLoad(filePath: string, faceIndex = 0): Promise<CachedEntry> {
    const key = `${filePath}#${faceIndex}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const engine = new FontEngine();
    const { info, fontBase64 } = await engine.load(filePath, faceIndex);
    const entry: CachedEntry = { engine, info, fontBase64, faceIndex };
    this.cache.set(key, entry);
    return entry;
  }

  public async processFile(
    filePath: string,
    page: number,
    pageSize: number,
    blockId = 'all',
    faceIndex = 0,
  ): Promise<FontDataPayload> {
    const { engine, info, fontBase64 } = await this.getOrLoad(filePath, faceIndex);
    const slice = engine.getGlyphSlice(page, pageSize, blockId);
    return {
      info,
      fontBase64,
      glyphCount: info.glyphCount,
      totalGlyphs: slice.totalGlyphs,
      page,
      pageSize,
      totalPages: slice.totalPages,
      blockId,
      glyphs: slice.glyphs,
    };
  }

  public async getGlyphPage(
    filePath: string,
    page: number,
    pageSize: number,
    blockId = 'all',
    faceIndex = 0,
  ): Promise<{
    page: number;
    pageSize: number;
    totalPages: number;
    totalGlyphs: number;
    blockId: string;
    glyphs: GlyphSummary[];
  }> {
    const { engine } = await this.getOrLoad(filePath, faceIndex);
    const slice = engine.getGlyphSlice(page, pageSize, blockId);
    return {
      page,
      pageSize,
      totalPages: slice.totalPages,
      totalGlyphs: slice.totalGlyphs,
      blockId,
      glyphs: slice.glyphs,
    };
  }

  public async findGlyphByUnicode(
    filePath: string,
    codePoint: number,
    pageSize: number,
    faceIndex = 0,
  ): Promise<{ glyph: GlyphSummary; page: number; pageSize: number; totalPages: number; glyphs: GlyphSummary[] } | null> {
    const { engine, info } = await this.getOrLoad(filePath, faceIndex);
    for (let i = 0; i < info.glyphCount; i += 1) {
      const g = engine.buildGlyph(i);
      if (g.unicode.includes(codePoint)) {
        return this.findGlyphByIndex(filePath, i, pageSize, faceIndex);
      }
    }
    return null;
  }

  public async findGlyphByIndex(
    filePath: string,
    index: number,
    pageSize: number,
    faceIndex = 0,
  ): Promise<{ glyph: GlyphSummary; page: number; pageSize: number; totalPages: number; glyphs: GlyphSummary[] } | null> {
    const { engine, info } = await this.getOrLoad(filePath, faceIndex);
    if (index < 0 || index >= info.glyphCount) return null;
    const page = Math.floor(index / pageSize);
    const slice = engine.getGlyphSlice(page, pageSize, 'all');
    const glyph = slice.glyphs.find((g) => g.index === index) ?? engine.buildGlyph(index);
    return { glyph, page, pageSize, totalPages: slice.totalPages, glyphs: slice.glyphs };
  }

  public async searchGlyphs(
    filePath: string,
    query: string,
    limit = 60,
    faceIndex = 0,
  ): Promise<GlyphSummary[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const { engine, info } = await this.getOrLoad(filePath, faceIndex);
    const qLower = trimmed.toLowerCase();
    const hexMatch = trimmed.match(/^(?:U\+|0x)?([0-9a-fA-F]{4,6})$/);
    const cpFromHex = hexMatch ? parseInt(hexMatch[1], 16) : null;
    const cpFromChar = Array.from(trimmed).length === 1 ? trimmed.codePointAt(0) ?? null : null;
    const idxMatch = /^#?(\d+)$/.test(trimmed) ? parseInt(trimmed.replace(/^#/, ''), 10) : null;

    const results: GlyphSummary[] = [];
    for (let i = 0; i < info.glyphCount && results.length < limit; i += 1) {
      const g = engine.buildGlyph(i);
      const match =
        (idxMatch !== null && i === idxMatch) ||
        (cpFromHex !== null && g.unicode.includes(cpFromHex)) ||
        (cpFromChar !== null && g.unicode.includes(cpFromChar)) ||
        g.name.toLowerCase().includes(qLower) ||
        g.unicode.some((u) => u.toString(16).toLowerCase().includes(qLower.replace(/^u\+/, '')));
      if (match) results.push(g);
    }
    return results;
  }

  public clearCache(filePath?: string): void {
    if (!filePath) {
      this.cache.clear();
      return;
    }
    for (const k of this.cache.keys()) {
      if (k.startsWith(`${filePath}#`)) this.cache.delete(k);
    }
  }
}
