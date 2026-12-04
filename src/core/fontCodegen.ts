export interface GlyphExportInput {
  name: string;
  unicode: number[];
  svgPath: string;
  advanceWidth: number;
}

export function generateGlyphSvg(
  glyph: GlyphExportInput,
  unitsPerEm: number,
  ascent: number,
  descent: number,
): string {
  const height = Math.max(1, ascent - descent || unitsPerEm);
  const width = Math.max(1, glyph.advanceWidth || unitsPerEm);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `  <g transform="translate(0, ${ascent}) scale(1, -1)">`,
    `    <path d="${glyph.svgPath}" fill="currentColor" />`,
    `  </g>`,
    `</svg>`,
  ].join('\n');
}

export function generateGlyphCssContent(codePoint: number): string {
  return `content: "\\${codePoint.toString(16).toLowerCase()}";`;
}

export function generateGlyphHtmlEntity(codePoint: number): string {
  return `&#x${codePoint.toString(16).toLowerCase()};`;
}

export function generateUnicodeEscape(codePoint: number): string {
  if (codePoint <= 0xffff) {
    return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return `\\u{${codePoint.toString(16).toUpperCase()}}`;
}

export function generateFontFaceCss(
  fontFamily: string,
  fileName: string,
  format: 'truetype' | 'opentype' | 'woff' | 'woff2' = 'truetype',
): string {
  return [
    `@font-face {`,
    `  font-family: '${fontFamily}';`,
    `  src: url('./${fileName}') format('${format}');`,
    `  font-weight: normal;`,
    `  font-style: normal;`,
    `  font-display: swap;`,
    `}`,
  ].join('\n');
}
