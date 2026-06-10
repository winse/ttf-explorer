import {
  Button,
  FormGroup,
  MenuItem,
} from '@blueprintjs/core';
import { Suggest } from '@blueprintjs/select';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import type { GlyphSummary } from '../types/font';
import { codePointToChar, formatUnicode, parseUnicodeInput } from '../utils/glyphSvg';

import { getPreviewFontFamily, loadPreviewFont } from '../utils/previewFont';

import { PanelHeader } from './PanelHeader';

function formatSelectedGlyphLabel(glyph: GlyphSummary): string {
  return glyph.name;
}

function findGlyphByCodePoint(
  codePoint: number,
  results: GlyphSummary[],
  current?: GlyphSummary | null,
): GlyphSummary | null {
  return results.find((glyph) => glyph.unicode.includes(codePoint))
    ?? (current?.unicode.includes(codePoint) ? current : null)
    ?? null;
}

function findGlyphByIndex(
  index: number,
  results: GlyphSummary[],
  current?: GlyphSummary | null,
): GlyphSummary | null {
  return results.find((glyph) => glyph.index === index)
    ?? (current?.index === index ? current : null)
    ?? null;
}

export interface TextPreviewProps {
  fontBase64: string;
  fontFamily: string;
  selectedGlyph?: GlyphSummary | null;
  glyphSearchResults: GlyphSummary[];
  onSearchGlyphs: (query: string) => void;
  onUnicodeLookup?: (codePoint: number) => void;
  onGlyphIndexLookup?: (index: number) => void;
}

export const TextPreview: React.FC<TextPreviewProps> = ({
  fontBase64,
  selectedGlyph,
  glyphSearchResults,
  onSearchGlyphs,
  onUnicodeLookup,
  onGlyphIndexLookup,
}) => {
  const [sampleText, setSampleText] = useState(
    'The quick brown fox jumps over the lazy dog.\n字体预览 Font Preview 1234567890',
  );
  const [glyphQuery, setGlyphQuery] = useState('');
  const [selectedSearchGlyph, setSelectedSearchGlyph] = useState<GlyphSummary | null>(null);
  const [unicodePreview, setUnicodePreview] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [fontReady, setFontReady] = useState(false);
  const [fontLoadError, setFontLoadError] = useState<string | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFontReady(false);
    setFontLoadError(null);

    loadPreviewFont(fontBase64)
      .then(() => {
        if (!cancelled) setFontReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFontLoadError(err instanceof Error ? err.message : 'Failed to load font for preview');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fontBase64]);

  const syncSelectedGlyphDisplay = useCallback((glyph: GlyphSummary) => {
    setSelectedSearchGlyph(glyph);
    setGlyphQuery(formatSelectedGlyphLabel(glyph));
    const codePoint = glyph.unicode[0];
    setUnicodePreview(codePoint !== undefined ? codePointToChar(codePoint) : '');
    setLookupError(null);
  }, []);

  useEffect(() => {
    if (!selectedGlyph) {
      return;
    }
    syncSelectedGlyphDisplay(selectedGlyph);
  }, [selectedGlyph?.index, selectedGlyph?.name, syncSelectedGlyphDisplay]);

  useEffect(() => {
    const handleLookupResult = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === 'glyphFound' && message.glyph) {
        syncSelectedGlyphDisplay(message.glyph as GlyphSummary);
        return;
      }

      if (message.type === 'glyphNotFound') {
        if (typeof message.codePoint === 'number') {
          const hex = Number(message.codePoint).toString(16).toUpperCase().padStart(4, '0');
          setLookupError(`No glyph mapped to U+${hex}`);
        } else if (typeof message.index === 'number') {
          setLookupError(`No glyph at index ${message.index}`);
        } else {
          setLookupError('Glyph not found');
        }
        setUnicodePreview('');
      }
    };

    window.addEventListener('message', handleLookupResult);
    return () => window.removeEventListener('message', handleLookupResult);
  }, [syncSelectedGlyphDisplay]);

  const scheduleGlyphSearch = useCallback((query: string) => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    searchTimerRef.current = setTimeout(() => {
      onSearchGlyphs(trimmed);
    }, 200);
  }, [onSearchGlyphs]);

  useEffect(() => () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
  }, []);

  const navigateToGlyph = useCallback((glyph: GlyphSummary) => {
    syncSelectedGlyphDisplay(glyph);
    onGlyphIndexLookup?.(glyph.index);
  }, [onGlyphIndexLookup, syncSelectedGlyphDisplay]);

  const applyGlyphLookup = useCallback(() => {
    const trimmed = glyphQuery.trim();
    if (!trimmed) {
      return;
    }

    const codePoint = parseUnicodeInput(trimmed);
    if (codePoint !== null) {
      const char = codePointToChar(codePoint);
      if (!char) {
        setLookupError('Invalid Unicode code point');
        return;
      }
      const match = findGlyphByCodePoint(codePoint, glyphSearchResults, selectedGlyph);
      if (match) {
        syncSelectedGlyphDisplay(match);
      } else {
        setLookupError(null);
        setUnicodePreview(char);
      }
      onUnicodeLookup?.(codePoint);
      return;
    }

    const indexMatch = trimmed.match(/^#?(\d+)$/);
    if (indexMatch) {
      const index = parseInt(indexMatch[1], 10);
      const match = findGlyphByIndex(index, glyphSearchResults, selectedGlyph);
      if (match) {
        syncSelectedGlyphDisplay(match);
      } else {
        setLookupError(null);
      }
      onGlyphIndexLookup?.(index);
      return;
    }

    const exactName = glyphSearchResults.find(
      (glyph) => glyph.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exactName) {
      navigateToGlyph(exactName);
      return;
    }

    if (glyphSearchResults.length === 1) {
      navigateToGlyph(glyphSearchResults[0]);
      return;
    }

    setLookupError('No matching glyph — pick from suggestions or enter name, ID, or Unicode');
  }, [
    glyphQuery,
    glyphSearchResults,
    navigateToGlyph,
    onGlyphIndexLookup,
    onUnicodeLookup,
    selectedGlyph,
    syncSelectedGlyphDisplay,
  ]);

  const appendGlyphToSample = useCallback(() => {
    const trimmed = glyphQuery.trim();
    if (!trimmed) {
      return;
    }

    let char = unicodePreview;
    if (!char) {
      const codePoint = parseUnicodeInput(trimmed);
      if (codePoint !== null) {
        char = codePointToChar(codePoint);
      }
    }

    if (!char) {
      setLookupError('Enter a valid glyph with a Unicode mapping to append');
      return;
    }

    setLookupError(null);
    setSampleText((prev) => `${prev}${char}`);
    applyGlyphLookup();
  }, [applyGlyphLookup, glyphQuery, unicodePreview]);

  const handleGlyphKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyGlyphLookup();
    }
  };

  const fontStyle = { fontFamily: getPreviewFontFamily() } as const;
  const previewClassName = fontReady ? '' : 'text-preview-font-loading';

  return (
    <section className="fe-panel text-preview-panel">
      <PanelHeader icon="text-highlight" title="Text Preview" />

      <div className="text-preview-body">
        {fontLoadError && (
          <p className="text-preview-font-error">{fontLoadError}</p>
        )}

        <div className="text-preview-unicode-row">
          <FormGroup
            label="Glyph lookup"
            labelFor="glyph-lookup"
            helperText={lookupError ?? 'Search by name, glyph ID (#42), or Unicode (E008 · U+E008)'}
            intent={lookupError ? 'danger' : 'none'}
            className="text-preview-unicode-input"
          >
            <Suggest<GlyphSummary>
              items={glyphSearchResults}
              query={glyphQuery}
              selectedItem={selectedSearchGlyph}
              itemsEqual="index"
              resetOnSelect
              inputValueRenderer={formatSelectedGlyphLabel}
              itemPredicate={() => true}
              popoverProps={{ minimal: true, matchTargetWidth: true }}
              inputProps={{
                id: 'glyph-lookup',
                placeholder: 'glyph name, #42, E008…',
                leftIcon: 'search',
                onKeyDown: handleGlyphKeyDown,
                rightElement: (
                  <Button
                    minimal
                    icon="arrow-right"
                    onClick={applyGlyphLookup}
                    title="Preview & go to glyph"
                  />
                ),
              }}
              onQueryChange={(query) => {
                setGlyphQuery(query);
                setLookupError(null);
                if (
                  selectedSearchGlyph
                  && query !== formatSelectedGlyphLabel(selectedSearchGlyph)
                ) {
                  setSelectedSearchGlyph(null);
                }
                scheduleGlyphSearch(query);
              }}
              onItemSelect={(glyph) => {
                navigateToGlyph(glyph);
              }}
              itemRenderer={(glyph, { handleClick, modifiers }) => (
                <MenuItem
                  active={modifiers.active}
                  key={glyph.index}
                  onClick={handleClick}
                  text={glyph.name}
                  label={`#${glyph.index} · ${formatUnicode(glyph.unicode)}`}
                />
              )}
              noResults={
                glyphQuery.trim()
                  ? <MenuItem disabled text="No matching glyphs" />
                  : null
              }
            />
          </FormGroup>

          <div className="text-preview-unicode-actions">
            {unicodePreview ? (
              <div
                className={`text-preview-unicode-char glyph-canvas ${previewClassName}`}
                style={fontStyle}
              >
                {unicodePreview}
              </div>
            ) : (
              <div className="text-preview-unicode-char text-preview-unicode-char--empty">
                ?
              </div>
            )}
            <Button small outlined onClick={appendGlyphToSample} disabled={!glyphQuery.trim()}>
              Append to sample
            </Button>
          </div>
        </div>

        <FormGroup label="Sample text" labelFor="sample-text" className="text-preview-sample-input">
          <textarea
            id="sample-text"
            className="fe-textarea"
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            rows={2}
          />
        </FormGroup>

        <div
          className={`text-preview-output glyph-canvas ${previewClassName}`}
          style={fontStyle}
        >
          {sampleText || <span className="text-preview-placeholder">Type above to preview…</span>}
        </div>
      </div>
    </section>
  );
};
