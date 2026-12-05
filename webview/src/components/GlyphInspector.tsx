import { Button, ButtonGroup, Icon } from '@blueprintjs/core';
import React, { useState } from 'react';
import {
  generateGlyphCssContent,
  generateGlyphHtmlEntity,
  generateGlyphSvg,
  generateUnicodeEscape,
} from '../../../src/core/fontCodegen';
import { FontInfo, GlyphSummary } from '../types/font';

export interface GlyphInspectorProps {
  glyph: GlyphSummary | null;
  info: FontInfo;
  onCopy: (text: string, label?: string) => void;
  locale: 'en' | 'zh';
}

export const GlyphInspector: React.FC<GlyphInspectorProps> = ({ glyph, info, onCopy, locale }) => {
  const [showMetrics, setShowMetrics] = useState(true);
  const [showPoints, setShowPoints] = useState(false);

  if (!glyph) {
    return (
      <div className="fe-inspector-empty">
        <Icon icon="font" size={28} />
        <span>{locale === 'zh' ? '点击左侧任意字形查看详情' : 'Select a glyph to inspect'}</span>
      </div>
    );
  }

  const upm = Math.max(1, info.unitsPerEm || 1000);
  const ascent = info.ascent ?? Math.round(upm * 0.8);
  const descent = info.descent ?? -Math.round(upm * 0.2);
  const capHeight = info.capHeight ?? Math.round(ascent * 0.72);
  const xHeight = info.xHeight ?? Math.round(ascent * 0.52);
  const adv = glyph.advanceWidth || upm;
  const padX = Math.round(upm * 0.18);
  const padY = Math.round(upm * 0.18);
  const vbWidth = Math.max(upm, adv) + padX * 2;
  const vbHeight = ascent - descent + padY * 2;

  const toSvgY = (fontY: number) => padY + (ascent - fontY);
  const primaryCp = glyph.unicode[0];
  const hexCp = primaryCp !== undefined ? `U+${primaryCp.toString(16).toUpperCase().padStart(4, '0')}` : '—';
  const contourCount = glyph.contours?.length ?? 0;

  return (
    <aside className="fe-inspector">
      <div className="fe-inspector-header">
        <div className="fe-inspector-title-group">
          <strong className="fe-inspector-name" title={glyph.name}>{glyph.name}</strong>
          <span className="fe-pill">#{glyph.index}</span>
          {primaryCp !== undefined && <span className="fe-pill is-accent">{hexCp}</span>}
        </div>
        <ButtonGroup minimal>
          <Button
            small
            active={showMetrics}
            onClick={() => setShowMetrics((v) => !v)}
            title={locale === 'zh' ? '度量参考线' : 'Metric guides'}
          >
            {locale === 'zh' ? '度量线' : 'Metrics'}
          </Button>
          <Button
            small
            active={showPoints}
            onClick={() => setShowPoints((v) => !v)}
            title={locale === 'zh' ? '贝塞尔控制点' : 'Bezier points'}
          >
            {locale === 'zh' ? '控制点' : 'Points'}
          </Button>
        </ButtonGroup>
      </div>

      <div className="fe-inspector-canvas-wrap">
        <svg
          className="fe-inspector-svg"
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {showMetrics && (
            <g className="fe-metric-guides">
              {/* Horizontal guides */}
              <line x1={0} y1={toSvgY(ascent)} x2={vbWidth} y2={toSvgY(ascent)} className="fe-guide-line" />
              <line x1={0} y1={toSvgY(capHeight)} x2={vbWidth} y2={toSvgY(capHeight)} className="fe-guide-line is-soft" />
              <line x1={0} y1={toSvgY(xHeight)} x2={vbWidth} y2={toSvgY(xHeight)} className="fe-guide-line is-soft" />
              <line x1={0} y1={toSvgY(0)} x2={vbWidth} y2={toSvgY(0)} className="fe-guide-line is-baseline" />
              <line x1={0} y1={toSvgY(descent)} x2={vbWidth} y2={toSvgY(descent)} className="fe-guide-line" />
              {/* Vertical advance guides */}
              <line x1={padX} y1={0} x2={padX} y2={vbHeight} className="fe-guide-line is-advance" />
              <line x1={padX + adv} y1={0} x2={padX + adv} y2={vbHeight} className="fe-guide-line is-advance" />
            </g>
          )}

          {/* Glyph vector path (flipped from font Y-up to SVG Y-down) */}
          <g transform={`translate(${padX}, ${padY + ascent}) scale(1, -1)`}>
            <path d={glyph.svgPath} className="fe-glyph-fill" />
            {showPoints &&
              glyph.contours?.map((contour, ci) =>
                contour.map((pt, pi) => (
                  <circle
                    key={`${ci}-${pi}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={Math.max(8, upm * 0.011)}
                    className={pt.onCurve ? 'fe-pt-on' : 'fe-pt-off'}
                  />
                )),
              )}
          </g>
        </svg>
      </div>

      <div className="fe-inspector-section">
        <div className="fe-section-label">{locale === 'zh' ? '度量参数' : 'Metrics'}</div>
        <div className="fe-kv-grid">
          <div className="fe-kv-row">
            <span>Unicode</span>
            <code>{hexCp}</code>
          </div>
          <div className="fe-kv-row">
            <span>{locale === 'zh' ? '分区' : 'Block'}</span>
            <span>{glyph.unicodeBlock || '—'}</span>
          </div>
          <div className="fe-kv-row">
            <span>Advance Width</span>
            <code>{glyph.advanceWidth}</code>
          </div>
          <div className="fe-kv-row">
            <span>LSB / RSB</span>
            <code>{glyph.leftSideBearing ?? glyph.bounds.xMin} / {glyph.rightSideBearing ?? (glyph.advanceWidth - glyph.bounds.xMax)}</code>
          </div>
          <div className="fe-kv-row">
            <span>Bounds</span>
            <code>({glyph.bounds.xMin}, {glyph.bounds.yMin}) – ({glyph.bounds.xMax}, {glyph.bounds.yMax})</code>
          </div>
          <div className="fe-kv-row">
            <span>{locale === 'zh' ? '轮廓数' : 'Contours'}</span>
            <code>{contourCount}</code>
          </div>
        </div>
      </div>

      <div className="fe-inspector-section">
        <div className="fe-section-label">{locale === 'zh' ? '一键复制代码' : 'Quick Copy'}</div>
        <div className="fe-copy-grid">
          {primaryCp !== undefined && (
            <Button
              small
              outlined
              icon="clipboard"
              onClick={() => onCopy(String.fromCodePoint(primaryCp), `${hexCp} (${glyph.name})`)}
            >
              {locale === 'zh' ? '字符' : 'Char'}
            </Button>
          )}
          <Button
            small
            outlined
            icon="code"
            onClick={() => onCopy(generateGlyphSvg(glyph, upm, ascent, descent), 'SVG')}
          >
            SVG
          </Button>
          <Button small outlined icon="draw" onClick={() => onCopy(glyph.svgPath, '<path>')}>
            &lt;path&gt;
          </Button>
          {primaryCp !== undefined && (
            <>
              <Button small outlined onClick={() => onCopy(generateGlyphCssContent(primaryCp), 'CSS')}>
                CSS
              </Button>
              <Button small outlined onClick={() => onCopy(generateGlyphHtmlEntity(primaryCp), 'HTML')}>
                HTML
              </Button>
              <Button small outlined onClick={() => onCopy(generateUnicodeEscape(primaryCp), hexCp)}>
                {hexCp}
              </Button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
