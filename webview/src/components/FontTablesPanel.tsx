import { Button, Card, HTMLTable, Tag } from '@blueprintjs/core';
import React from 'react';
import { generateFontFaceCss } from '../../../src/core/fontCodegen';

export interface FontTablesPanelProps {
  fontFamily: string;
  fileName: string;
  format: string;
  tables: Array<{ tag: string; checksum: string; offset: number; length: number }>;
  onCopy?: (text: string) => void;
}

export const FontTablesPanel: React.FC<FontTablesPanelProps> = ({
  fontFamily,
  fileName,
  format,
  tables,
  onCopy,
}) => {
  const fmtMap: Record<string, 'truetype' | 'opentype' | 'woff' | 'woff2'> = {
    ttf: 'truetype',
    ttc: 'truetype',
    otf: 'opentype',
    woff: 'woff',
    woff2: 'woff2',
  };
  const cssSnippet = generateFontFaceCss(fontFamily, fileName, fmtMap[format] ?? 'truetype');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h4 style={{ margin: 0 }}>@font-face CSS</h4>
          {onCopy && (
            <Button small icon="clipboard" onClick={() => onCopy(cssSnippet)}>
              Copy CSS
            </Button>
          )}
        </div>
        <pre style={{ margin: 0, fontSize: 12, overflow: 'auto' }}>{cssSnippet}</pre>
      </Card>

      <Card>
        <h4 style={{ marginTop: 0 }}>OpenType Tables ({tables.length})</h4>
        <HTMLTable compact striped style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Tag</th>
              <th>Checksum</th>
              <th>Offset</th>
              <th>Length</th>
            </tr>
          </thead>
          <tbody>
            {tables.map((t) => (
              <tr key={`${t.tag}-${t.offset}`}>
                <td><Tag minimal><code>{t.tag}</code></Tag></td>
                <td><code>{t.checksum}</code></td>
                <td>{t.offset.toLocaleString()}</td>
                <td>{t.length.toLocaleString()} B</td>
              </tr>
            ))}
          </tbody>
        </HTMLTable>
      </Card>
    </div>
  );
};
