import {
  Button,
  HTMLSelect,
  Icon,
  InputGroup,
  NonIdealState,
  Spinner,
} from '@blueprintjs/core';
import React, { useEffect, useMemo, useState } from 'react';
import { FontTablesPanel } from './components/FontTablesPanel';
import { GlyphInspector } from './components/GlyphInspector';
import { ThemedFontViewer } from './components/ThemedFontViewer';
import { WaterfallPreview } from './components/WaterfallPreview';
import { useFontViewer } from './hooks/useFontViewer';

type StudioTab = 'glyphs' | 'waterfall' | 'tables';

function formatBytes(bytes?: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FontStudioApp: React.FC = () => {
  const {
    loading,
    error,
    info,
    fontBase64,
    glyphCount,
    totalGlyphs,
    page,
    pageSize,
    totalPages,
    blockId,
    faceIndex,
    glyphs,
    selectedGlyph,
    setSelectedGlyph,
    loadPage,
    selectBlock,
    switchFace,
    searchGlyphs,
    glyphSearchResults,
    clearSearch,
  } = useFontViewer();

  const [tab, setTab] = useState<StudioTab>('glyphs');
  const [query, setQuery] = useState('');
  const [locale, setLocale] = useState<'zh' | 'en'>(() =>
    (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en',
  );

  // Register @font-face in document for live Waterfall preview
  const previewFamily = 'FontExplorerLivePreview';
  useEffect(() => {
    if (!fontBase64) return;
    const styleEl = document.createElement('style');
    styleEl.textContent = `@font-face { font-family: '${previewFamily}'; src: url(data:font/ttf;base64,${fontBase64}); }`;
    document.head.appendChild(styleEl);
    return () => {
      document.head.removeChild(styleEl);
    };
  }, [fontBase64]);

  const displayedGlyphs = useMemo(
    () => (glyphSearchResults !== null ? glyphSearchResults : glyphs),
    [glyphSearchResults, glyphs],
  );

  const handleCopy = (text: string) => {
    window.vscode?.postMessage({ type: 'copyToClipboard', data: text });
  };

  if (loading && !info) {
    return (
      <div className="fe-loading">
        <Spinner size={32} />
        <p>{locale === 'zh' ? '正在解析字体…' : 'Loading font…'}</p>
      </div>
    );
  }

  if (error) {
    return (
      <NonIdealState
        icon="error"
        title={locale === 'zh' ? '字体加载失败' : 'Failed to load font'}
        description={error}
      />
    );
  }

  if (!info) {
    return (
      <NonIdealState
        icon="font"
        title={locale === 'zh' ? '未加载字体' : 'No font loaded'}
        description="Open a .ttf, .otf, .woff, .woff2, or .ttc file."
      />
    );
  }

  const upm = Math.max(1, info.unitsPerEm || 1000);
  const ascent = info.ascent ?? Math.round(upm * 0.8);
  const descent = info.descent ?? -Math.round(upm * 0.2);

  return (
    <div className="fe-shell">
      {/* Full-width 38px Studio Top Bar (matching Parquet Explorer v1.0) */}
      <header className="fe-topbar">
        <div className="fe-topbar-left">
          <Icon icon="font" size={14} className="fe-topbar-icon" />
          <span className="fe-topbar-title">{info.fontFamily}</span>
          <span className="fe-format-pill">{(info.format || 'ttf').toUpperCase()}</span>
          <span className="fe-topbar-stat">
            {glyphCount.toLocaleString()} {locale === 'zh' ? '字形' : 'glyphs'} · UPM {upm} · {formatBytes(info.fileSizeBytes)}
          </span>
          {(info.faceCount ?? 1) > 1 && (
            <HTMLSelect
              minimal
              value={faceIndex}
              options={Array.from({ length: info.faceCount ?? 1 }, (_, i) => ({
                label: `Face #${i + 1}`,
                value: i,
              }))}
              onChange={(e) => switchFace(Number(e.currentTarget.value))}
            />
          )}
        </div>

        <div className="fe-topbar-right">
          <div className="fe-segmented">
            <button
              type="button"
              className={`fe-seg-btn ${tab === 'glyphs' ? 'is-active' : ''}`}
              onClick={() => setTab('glyphs')}
            >
              <Icon icon="grid-view" size={12} />
              <span>{locale === 'zh' ? '字形' : 'Glyphs'}</span>
            </button>
            <button
              type="button"
              className={`fe-seg-btn ${tab === 'waterfall' ? 'is-active' : ''}`}
              onClick={() => setTab('waterfall')}
            >
              <Icon icon="align-left" size={12} />
              <span>{locale === 'zh' ? '瀑布流预览' : 'Waterfall'}</span>
            </button>
            <button
              type="button"
              className={`fe-seg-btn ${tab === 'tables' ? 'is-active' : ''}`}
              onClick={() => setTab('tables')}
            >
              <Icon icon="th-list" size={12} />
              <span>{locale === 'zh' ? '表与元信息' : 'Tables & Info'}</span>
            </button>
          </div>
          <Button
            small
            minimal
            className="fe-lang-btn"
            onClick={() => setLocale((l) => (l === 'zh' ? 'en' : 'zh'))}
          >
            {locale === 'zh' ? 'EN' : '中文'}
          </Button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="fe-body">
        {tab === 'glyphs' && (
          <div className="fe-glyphs-workspace">
            {/* Left Sidebar: Search + Unicode Blocks */}
            <aside className="fe-sidebar">
              <div className="fe-sidebar-search">
                <InputGroup
                  small
                  leftIcon="search"
                  placeholder={locale === 'zh' ? '字符 / U+E001 / 名称…' : 'Char / U+E001 / name…'}
                  value={query}
                  onChange={(e) => {
                    const v = e.target.value;
                    setQuery(v);
                    searchGlyphs(v);
                  }}
                  rightElement={
                    query ? (
                      <Button
                        minimal
                        small
                        icon="cross"
                        onClick={() => {
                          setQuery('');
                          clearSearch();
                        }}
                      />
                    ) : undefined
                  }
                />
              </div>

              <div className="fe-block-list">
                <button
                  type="button"
                  className={`fe-block-item ${blockId === 'all' && !glyphSearchResults ? 'is-active' : ''}`}
                  onClick={() => {
                    setQuery('');
                    selectBlock('all');
                  }}
                >
                  <span className="fe-block-name">{locale === 'zh' ? '全部字形' : 'All Glyphs'}</span>
                  <span className="fe-block-count">{glyphCount}</span>
                </button>
                {(info.unicodeBlocks ?? []).map((blk) => (
                  <button
                    key={blk.id}
                    type="button"
                    className={`fe-block-item ${blockId === blk.id && !glyphSearchResults ? 'is-active' : ''}`}
                    onClick={() => {
                      setQuery('');
                      selectBlock(blk.id);
                    }}
                  >
                    <span className="fe-block-name" title={blk.name}>{blk.name}</span>
                    <span className="fe-block-count">{blk.count}</span>
                  </button>
                ))}
              </div>
            </aside>

            {/* Center: Full-Width Responsive Glyph Grid + Compact Pagination */}
            <main className="fe-grid-pane">
              <div className="fe-grid-scroll">
                <div className="fe-glyph-grid">
                  {displayedGlyphs.map((g) => {
                    const cp = g.unicode[0];
                    const codeLabel = cp !== undefined ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : `#${g.index}`;
                    const isSelected = selectedGlyph?.index === g.index;
                    const vbW = Math.max(upm, g.advanceWidth || upm);
                    const vbH = Math.max(1, ascent - descent);
                    return (
                      <button
                        key={g.index}
                        type="button"
                        className={`fe-glyph-card ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => setSelectedGlyph(g)}
                        title={`${g.name} (${codeLabel})`}
                      >
                        <div className="fe-glyph-thumb">
                          <svg viewBox={`0 0 ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet">
                            <g transform={`translate(0, ${ascent}) scale(1, -1)`}>
                              <path d={g.svgPath} fill="currentColor" />
                            </g>
                          </svg>
                        </div>
                        <div className="fe-glyph-meta">
                          <span className="fe-glyph-code">{codeLabel}</span>
                          <span className="fe-glyph-name">{g.name}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {glyphSearchResults === null && (
                <footer className="fe-pagination">
                  <div className="fe-pagination-left">
                    <span>{locale === 'zh' ? '每页' : 'Page Size'}</span>
                    <HTMLSelect
                      minimal
                      value={pageSize}
                      options={[60, 120, 240, 400].map((n) => ({ label: String(n), value: n }))}
                      onChange={(e) => loadPage(0, Number(e.currentTarget.value))}
                    />
                  </div>
                  <div className="fe-pagination-center">
                    <Button minimal small icon="double-chevron-left" disabled={page <= 0} onClick={() => loadPage(0)} />
                    <Button minimal small icon="chevron-left" disabled={page <= 0} onClick={() => loadPage(page - 1)} />
                    <span className="fe-page-num">
                      <strong>{page + 1}</strong> / {totalPages}
                    </span>
                    <Button minimal small icon="chevron-right" disabled={page + 1 >= totalPages} onClick={() => loadPage(page + 1)} />
                    <Button minimal small icon="double-chevron-right" disabled={page + 1 >= totalPages} onClick={() => loadPage(totalPages - 1)} />
                  </div>
                  <div className="fe-pagination-right">
                    {totalGlyphs.toLocaleString()} {locale === 'zh' ? '个字形' : 'glyphs'}
                  </div>
                </footer>
              )}
            </main>

            {/* Right: Interactive Glyph Inspector */}
            <GlyphInspector glyph={selectedGlyph} info={info} onCopy={handleCopy} locale={locale} />
          </div>
        )}

        {tab === 'waterfall' && (
          <div className="fe-tab-scroll">
            <WaterfallPreview
              fontFamilyCss={`'${previewFamily}', sans-serif`}
              variableAxes={info.variableAxes}
            />
          </div>
        )}

        {tab === 'tables' && (
          <div className="fe-tab-scroll fe-tables-layout">
            <div className="fe-info-card">
              <h4>{locale === 'zh' ? '字体元信息' : 'Font Information'}</h4>
              <div className="fe-kv-grid">
                <div className="fe-kv-row"><span>Family</span><code>{info.fontFamily}</code></div>
                <div className="fe-kv-row"><span>SubFamily</span><code>{info.fontSubFamily}</code></div>
                <div className="fe-kv-row"><span>Full Name</span><code>{info.fullName}</code></div>
                <div className="fe-kv-row"><span>Version</span><code>{info.version || '—'}</code></div>
                <div className="fe-kv-row"><span>File</span><code>{info.fileName} ({formatBytes(info.fileSizeBytes)})</code></div>
                <div className="fe-kv-row"><span>UPM / Asc / Desc</span><code>{upm} / {ascent} / {descent}</code></div>
                <div className="fe-kv-row"><span>Cap / x-Height</span><code>{info.capHeight ?? '—'} / {info.xHeight ?? '—'}</code></div>
                {info.copyright && <div className="fe-kv-row"><span>Copyright</span><span>{info.copyright}</span></div>}
                {info.license && <div className="fe-kv-row"><span>License</span><span>{info.license}</span></div>}
              </div>
            </div>
            <FontTablesPanel
              fontFamily={info.fontFamily}
              fileName={info.fileName}
              format={info.format || 'ttf'}
              tables={info.tables ?? []}
              onCopy={handleCopy}
            />
          </div>
        )}
      </div>
    </div>
  );
};

const App: React.FC = () => (
  <ThemedFontViewer>
    <FontStudioApp />
  </ThemedFontViewer>
);

export default App;
