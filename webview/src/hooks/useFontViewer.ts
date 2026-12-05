import { useCallback, useEffect, useState } from 'react';
import { FontInfo, GlyphSummary } from '../types/font';

export interface UseFontViewerReturn {
  loading: boolean;
  error: string | null;
  info: FontInfo | null;
  fontBase64: string;
  glyphCount: number;
  totalGlyphs: number;
  page: number;
  pageSize: number;
  totalPages: number;
  blockId: string;
  faceIndex: number;
  glyphs: GlyphSummary[];
  selectedGlyph: GlyphSummary | null;
  setSelectedGlyph: (g: GlyphSummary | null) => void;
  loadPage: (page: number, nextPageSize?: number, nextBlockId?: string) => void;
  selectBlock: (blockId: string) => void;
  switchFace: (faceIndex: number) => void;
  searchGlyphs: (query: string) => void;
  glyphSearchResults: GlyphSummary[] | null;
  clearSearch: () => void;
}

export function useFontViewer(): UseFontViewerReturn {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<FontInfo | null>(null);
  const [fontBase64, setFontBase64] = useState('');
  const [glyphCount, setGlyphCount] = useState(0);
  const [totalGlyphs, setTotalGlyphs] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(120);
  const [totalPages, setTotalPages] = useState(1);
  const [blockId, setBlockId] = useState('all');
  const [faceIndex, setFaceIndex] = useState(0);
  const [glyphs, setGlyphs] = useState<GlyphSummary[]>([]);
  const [selectedGlyph, setSelectedGlyph] = useState<GlyphSummary | null>(null);
  const [glyphSearchResults, setGlyphSearchResults] = useState<GlyphSummary[] | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || !msg.type) return;

      switch (msg.type) {
        case 'loading':
          setLoading(true);
          break;
        case 'error':
          setError(msg.message || 'Failed to load font');
          setLoading(false);
          break;
        case 'fontData':
          setInfo(msg.info);
          setFontBase64(msg.fontBase64 || '');
          setGlyphCount(msg.glyphCount ?? 0);
          setTotalGlyphs(msg.totalGlyphs ?? msg.glyphCount ?? 0);
          setPage(msg.page ?? 0);
          setPageSize(msg.pageSize ?? 120);
          setTotalPages(msg.totalPages ?? 1);
          setBlockId(msg.blockId ?? 'all');
          setFaceIndex(msg.info?.faceIndex ?? 0);
          setGlyphs(msg.glyphs ?? []);
          setSelectedGlyph((msg.glyphs && msg.glyphs[0]) || null);
          setGlyphSearchResults(null);
          setLoading(false);
          setError(null);
          break;
        case 'glyphPage':
          setPage(msg.page ?? 0);
          setPageSize(msg.pageSize ?? 120);
          setTotalPages(msg.totalPages ?? 1);
          setTotalGlyphs(msg.totalGlyphs ?? glyphCount);
          if (msg.blockId) setBlockId(msg.blockId);
          setGlyphs(msg.glyphs ?? []);
          if (msg.glyphs && msg.glyphs.length > 0) {
            setSelectedGlyph(msg.glyphs[0]);
          }
          break;
        case 'glyphSearchResults':
          setGlyphSearchResults(msg.results ?? []);
          break;
        case 'glyphFound':
          if (msg.glyph) setSelectedGlyph(msg.glyph);
          if (msg.glyphs) {
            setGlyphs(msg.glyphs);
            setPage(msg.page ?? 0);
            setTotalPages(msg.totalPages ?? 1);
          }
          break;
      }
    };

    window.addEventListener('message', onMessage);
    window.vscode?.postMessage({ type: 'getFontData' });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const loadPage = useCallback(
    (nextPage: number, nextPageSize?: number, nextBlockId?: string) => {
      const targetSize = nextPageSize ?? pageSize;
      const targetBlock = nextBlockId ?? blockId;
      window.vscode?.postMessage({
        type: 'getGlyphPage',
        page: Math.max(0, nextPage),
        pageSize: targetSize,
        blockId: targetBlock,
        faceIndex,
      });
    },
    [pageSize, blockId, faceIndex],
  );

  const selectBlock = useCallback(
    (nextBlockId: string) => {
      setBlockId(nextBlockId);
      setGlyphSearchResults(null);
      window.vscode?.postMessage({
        type: 'getGlyphPage',
        page: 0,
        pageSize,
        blockId: nextBlockId,
        faceIndex,
      });
    },
    [pageSize, faceIndex],
  );

  const switchFace = useCallback(
    (nextFace: number) => {
      setFaceIndex(nextFace);
      window.vscode?.postMessage({ type: 'getFontData', faceIndex: nextFace, pageSize });
    },
    [pageSize],
  );

  const searchGlyphs = useCallback(
    (query: string) => {
      if (!query.trim()) {
        setGlyphSearchResults(null);
        return;
      }
      window.vscode?.postMessage({ type: 'searchGlyphs', query, faceIndex });
    },
    [faceIndex],
  );

  const clearSearch = useCallback(() => setGlyphSearchResults(null), []);

  return {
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
  };
}
