export interface ContourPoint {
  x: number;
  y: number;
  onCurve: boolean;
}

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

export interface UnicodeBlockStat {
  id: string;
  name: string;
  start: number;
  end: number;
  count: number;
}

export interface GlyphSummary {
  index: number;
  name: string;
  unicode: number[];
  svgPath: string;
  advanceWidth: number;
  leftSideBearing?: number;
  rightSideBearing?: number;
  bounds: { xMin: number; yMin: number; xMax: number; yMax: number };
  compound: boolean;
  contours?: ContourPoint[][];
  unicodeBlock?: string;
}

export interface FontInfo {
  fontFamily: string;
  fontSubFamily: string;
  fullName: string;
  version: string;
  copyright?: string;
  license?: string;
  licenseUrl?: string;
  unitsPerEm: number;
  glyphCount: number;
  ascent: number;
  descent: number;
  capHeight?: number;
  xHeight?: number;
  fileName: string;
  fileSizeBytes?: number;
  format?: string;
  faceCount?: number;
  faceIndex?: number;
  tables?: OpenTypeTableRecord[];
  variableAxes?: VariableFontAxis[];
  unicodeBlocks?: UnicodeBlockStat[];
}
