import * as fs from 'fs';
import * as path from 'path';
import { createFont, woff2 } from 'fonteditor-core';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const glyf2svg = require('fonteditor-core/lib/ttf/util/glyf2svg').default
  ?? require('fonteditor-core/lib/ttf/util/glyf2svg');

export type SupportedFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2' | 'ttc';

export interface OpenTypeTableRecord {
  tag: string;
  checksum: string;
  offset: number;
  length: number;
}

export interface VariableFontAxis {
  tag: string;
  minValue: number;
  defaultValue: number;
  maxValue: number;
}

export interface ContourPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

export interface UnicodeBlockStat {
  id: string;
  name: string;
  start: number;
  end: number;
  count: number;
}

export interface EnhancedGlyphSummary {
  index: number;
  name: string;
  unicode: number[];
  svgPath: string;
  advanceWidth: number;
  leftSideBearing: number;
  rightSideBearing: number;
  bounds: { xMin: number; yMin: number; xMax: number; yMax: number };
  compound: boolean;
  contours: ContourPoint[][];
  unicodeBlock: string;
}

export interface EnhancedFontInfo {
  fontFamily: string;
  fontSubFamily: string;
  fullName: string;
  version: string;
  copyright: string;
  license: string;
  licenseUrl: string;
  unitsPerEm: number;
  glyphCount: number;
  ascent: number;
  descent: number;
  capHeight: number;
  xHeight: number;
  fileName: string;
  fileSizeBytes: number;
  format: SupportedFontFormat;
  faceCount: number;
  faceIndex: number;
  tables: OpenTypeTableRecord[];
  variableAxes: VariableFontAxis[];
  unicodeBlocks: UnicodeBlockStat[];
}

const UNICODE_BLOCKS: Array<{ id: string; name: string; start: number; end: number }> = [
  { id: 'basic-latin', name: 'Basic Latin', start: 0x0000, end: 0x007f },
  { id: 'latin-1', name: 'Latin-1 Supplement', start: 0x0080, end: 0x00ff },
  { id: 'latin-ext', name: 'Latin Extended', start: 0x0100, end: 0x024f },
  { id: 'punctuation', name: 'General Punctuation', start: 0x2000, end: 0x206f },
  { id: 'arrows-math', name: 'Arrows & Math Operators', start: 0x2190, end: 0x22ff },
  { id: 'cjk-symbols', name: 'CJK Symbols & Punctuation', start: 0x3000, end: 0x303f },
  { id: 'cjk-unified', name: 'CJK Unified Ideographs', start: 0x4e00, end: 0x9fff },
  { id: 'pua', name: 'Private Use Area (IconFont)', start: 0xe000, end: 0xf8ff },
  { id: 'fullwidth', name: 'Halfwidth & Fullwidth Forms', start: 0xff00, end: 0xffef },
  { id: 'emoji', name: 'Emoji & Pictographs', start: 0x1f300, end: 0x1faff },
];

export function classifyUnicodeBlock(codePoint: number | undefined): { id: string; name: string } {
  if (codePoint === undefined) return { id: 'unmapped', name: 'Unmapped / Special' };
  for (const b of UNICODE_BLOCKS) {
    if (codePoint >= b.start && codePoint <= b.end) return { id: b.id, name: b.name };
  }
  return { id: 'other', name: 'Other Unicode' };
}

export function detectFontFormat(filePath: string, buf: Buffer): SupportedFontFormat {
  if (buf.length >= 4) {
    const tag = buf.subarray(0, 4).toString('ascii');
    if (tag === 'wOF2') return 'woff2';
    if (tag === 'wOFF') return 'woff';
    if (tag === 'OTTO') return 'otf';
    if (tag === 'ttcf') return 'ttc';
  }
  const ext = path.extname(filePath).toLowerCase().replace('.', '');
  if (ext === 'otf' || ext === 'woff' || ext === 'woff2' || ext === 'ttc') return ext;
  return 'ttf';
}

export function extractTtcFace(ttcBuf: Buffer, faceIndex: number): { sfnt: Buffer; faceCount: number } {
  const numFonts = ttcBuf.readUInt32BE(8);
  const idx = Math.max(0, Math.min(numFonts - 1, faceIndex));
  const tableDirOffset = ttcBuf.readUInt32BE(12 + idx * 4);
  const numTables = ttcBuf.readUInt16BE(tableDirOffset + 4);
  const headerLen = 12 + numTables * 16;

  const records: Array<{ tag: Buffer; checksum: number; oldOffset: number; length: number }> = [];
  let totalDataLen = 0;
  for (let i = 0; i < numTables; i += 1) {
    const recOff = tableDirOffset + 12 + i * 16;
    const length = ttcBuf.readUInt32BE(recOff + 12);
    records.push({
      tag: ttcBuf.subarray(recOff, recOff + 4),
      checksum: ttcBuf.readUInt32BE(recOff + 4),
      oldOffset: ttcBuf.readUInt32BE(recOff + 8),
      length,
    });
    totalDataLen += (length + 3) & ~3;
  }

  const out = Buffer.alloc(headerLen + totalDataLen);
  ttcBuf.copy(out, 0, tableDirOffset, tableDirOffset + 12);
  let writeOff = headerLen;
  for (let i = 0; i < records.length; i += 1) {
    const r = records[i];
    const dirOff = 12 + i * 16;
    r.tag.copy(out, dirOff);
    out.writeUInt32BE(r.checksum, dirOff + 4);
    out.writeUInt32BE(writeOff, dirOff + 8);
    out.writeUInt32BE(r.length, dirOff + 12);
    ttcBuf.copy(out, writeOff, r.oldOffset, r.oldOffset + r.length);
    writeOff += (r.length + 3) & ~3;
  }
  return { sfnt: out, faceCount: numFonts };
}

export function parseOpenTypeTables(sfntBuf: Buffer): OpenTypeTableRecord[] {
  if (sfntBuf.length < 12) return [];
  const sig = sfntBuf.readUInt32BE(0);
  if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) return [];
  const numTables = sfntBuf.readUInt16BE(4);
  const tables: OpenTypeTableRecord[] = [];
  for (let i = 0; i < numTables; i += 1) {
    const off = 12 + i * 16;
    if (off + 16 > sfntBuf.length) break;
    tables.push({
      tag: sfntBuf.subarray(off, off + 4).toString('ascii'),
      checksum: `0x${sfntBuf.readUInt32BE(off + 4).toString(16).toUpperCase().padStart(8, '0')}`,
      offset: sfntBuf.readUInt32BE(off + 8),
      length: sfntBuf.readUInt32BE(off + 12),
    });
  }
  return tables;
}

export function parseVariableAxes(sfntBuf: Buffer, tables: OpenTypeTableRecord[]): VariableFontAxis[] {
  const fvar = tables.find((t) => t.tag === 'fvar');
  if (!fvar || fvar.offset + 16 > sfntBuf.length) return [];
  const axesArrayOffset = sfntBuf.readUInt16BE(fvar.offset + 4);
  const axisCount = sfntBuf.readUInt16BE(fvar.offset + 8);
  const axisSize = sfntBuf.readUInt16BE(fvar.offset + 10);
  const axes: VariableFontAxis[] = [];
  for (let i = 0; i < axisCount; i += 1) {
    const off = fvar.offset + axesArrayOffset + i * axisSize;
    if (off + 16 > sfntBuf.length) break;
    axes.push({
      tag: sfntBuf.subarray(off, off + 4).toString('ascii'),
      minValue: Number((sfntBuf.readInt32BE(off + 4) / 65536).toFixed(2)),
      defaultValue: Number((sfntBuf.readInt32BE(off + 8) / 65536).toFixed(2)),
      maxValue: Number((sfntBuf.readInt32BE(off + 12) / 65536).toFixed(2)),
    });
  }
  return axes;
}

let woff2Ready = false;
async function ensureWoff2Ready(): Promise<void> {
  if (woff2Ready) return;
  if (woff2 && typeof woff2.init === 'function') {
    await woff2.init();
  }
  woff2Ready = true;
}

export class FontEngine {
  private ttfObject: Record<string, any> | null = null;
  private info: EnhancedFontInfo | null = null;
  private rawBase64 = '';
  private blockIndexMap = new Map<string, number[]>();

  public async load(filePath: string, faceIndex = 0): Promise<{ info: EnhancedFontInfo; fontBase64: string }> {
    const fileBuf = await fs.promises.readFile(filePath);
    const format = detectFontFormat(filePath, fileBuf);
    let parseBuf = fileBuf;
    let faceCount = 1;
    let effectiveType: 'ttf' | 'otf' | 'woff' | 'woff2' = format === 'ttc' ? 'ttf' : format;

    if (format === 'ttc') {
      const extracted = extractTtcFace(fileBuf, faceIndex);
      parseBuf = extracted.sfnt;
      faceCount = extracted.faceCount;
    }
    if (effectiveType === 'woff2') {
      await ensureWoff2Ready();
    }

    const font = createFont(parseBuf, {
      type: effectiveType,
      hinting: false,
      compound2simple: false,
    });
    const ttfObject = font.get() as Record<string, any>;
    this.ttfObject = ttfObject;

    let sfntBuf = parseBuf;
    if (effectiveType === 'woff' || effectiveType === 'woff2') {
      try {
        sfntBuf = Buffer.from(font.write({ type: 'ttf', toBuffer: true }) as unknown as Uint8Array);
      } catch {
        sfntBuf = parseBuf;
      }
    }

    const tables = parseOpenTypeTables(sfntBuf);
    const variableAxes = parseVariableAxes(sfntBuf, tables);

    this.blockIndexMap.clear();
    const blockCounts = new Map<string, number>();
    const glyfList: any[] = ttfObject.glyf ?? [];
    for (let i = 0; i < glyfList.length; i += 1) {
      const cp = Array.isArray(glyfList[i]?.unicode) ? glyfList[i].unicode[0] : undefined;
      const blk = classifyUnicodeBlock(cp);
      blockCounts.set(blk.id, (blockCounts.get(blk.id) ?? 0) + 1);
      const list = this.blockIndexMap.get(blk.id) ?? [];
      list.push(i);
      this.blockIndexMap.set(blk.id, list);
    }

    const unicodeBlocks: UnicodeBlockStat[] = [];
    for (const b of UNICODE_BLOCKS) {
      const count = blockCounts.get(b.id) ?? 0;
      if (count > 0) unicodeBlocks.push({ ...b, count });
    }
    if (blockCounts.get('other')) {
      unicodeBlocks.push({ id: 'other', name: 'Other Unicode', start: 0, end: 0x10ffff, count: blockCounts.get('other')! });
    }
    if (blockCounts.get('unmapped')) {
      unicodeBlocks.push({ id: 'unmapped', name: 'Unmapped / Special', start: 0, end: 0, count: blockCounts.get('unmapped')! });
    }

    const name = ttfObject.name ?? {};
    const head = ttfObject.head ?? {};
    const hhea = ttfObject.hhea ?? {};
    const os2 = ttfObject['OS/2'] ?? {};

    this.info = {
      fontFamily: name.fontFamily || path.basename(filePath),
      fontSubFamily: name.fontSubFamily || 'Regular',
      fullName: name.fullName || name.fontFamily || path.basename(filePath),
      version: name.version || '',
      copyright: name.copyright || '',
      license: name.licence || name.license || '',
      licenseUrl: name.licenceURL || name.licenseURL || '',
      unitsPerEm: head.unitsPerEm ?? 1000,
      glyphCount: glyfList.length,
      ascent: hhea.ascent ?? os2.sTypoAscender ?? 800,
      descent: hhea.descent ?? os2.sTypoDescender ?? -200,
      capHeight: os2.sCapHeight ?? Math.round((hhea.ascent ?? 800) * 0.72),
      xHeight: os2.sxHeight ?? Math.round((hhea.ascent ?? 800) * 0.52),
      fileName: path.basename(filePath),
      fileSizeBytes: fileBuf.byteLength,
      format,
      faceCount,
      faceIndex,
      tables,
      variableAxes,
      unicodeBlocks,
    };
    this.rawBase64 = parseBuf.toString('base64');

    return { info: this.info, fontBase64: this.rawBase64 };
  }

  public getGlyphSlice(page: number, pageSize: number, blockId?: string): {
    glyphs: EnhancedGlyphSummary[];
    totalGlyphs: number;
    totalPages: number;
  } {
    if (!this.ttfObject) throw new Error('FontEngine not loaded');
    const glyfList: any[] = this.ttfObject.glyf ?? [];
    const indices = blockId && blockId !== 'all'
      ? this.blockIndexMap.get(blockId) ?? []
      : null;
    const totalGlyphs = indices ? indices.length : glyfList.length;
    const totalPages = Math.max(1, Math.ceil(totalGlyphs / pageSize));
    const start = Math.max(0, page) * pageSize;
    const end = Math.min(totalGlyphs, start + pageSize);

    const glyphs: EnhancedGlyphSummary[] = [];
    for (let pos = start; pos < end; pos += 1) {
      const idx = indices ? indices[pos] : pos;
      glyphs.push(this.buildGlyph(idx));
    }
    return { glyphs, totalGlyphs, totalPages };
  }

  public buildGlyph(index: number): EnhancedGlyphSummary {
    const ttf = this.ttfObject!;
    const g = ttf.glyf[index] ?? {};
    let svgPath = '';
    try {
      svgPath = glyf2svg(g, ttf) || '';
    } catch {
      svgPath = '';
    }
    const contours: ContourPoint[][] = Array.isArray(g.contours)
      ? g.contours.map((c: any[]) =>
          c.map((pt) => ({
            x: Number(pt.x ?? 0),
            y: Number(pt.y ?? 0),
            onCurve: Boolean(pt.onCurve),
          })),
        )
      : [];
    const xMin = g.xMin ?? 0;
    const xMax = g.xMax ?? 0;
    const yMin = g.yMin ?? 0;
    const yMax = g.yMax ?? 0;
    const advanceWidth = g.advanceWidth ?? ttf.head?.unitsPerEm ?? 1000;
    const leftSideBearing = g.leftSideBearing ?? xMin;
    const rightSideBearing = advanceWidth - xMax;
    const unicode: number[] = Array.isArray(g.unicode) ? g.unicode : [];

    return {
      index,
      name: g.name || `.notdef${index}`,
      unicode,
      svgPath,
      advanceWidth,
      leftSideBearing,
      rightSideBearing,
      bounds: { xMin, yMin, xMax, yMax },
      compound: Boolean(g.compound),
      contours,
      unicodeBlock: classifyUnicodeBlock(unicode[0]).name,
    };
  }
}
