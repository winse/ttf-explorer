import {
  Button,
  HTMLSelect,
  Icon,
  InputGroup,
  Menu,
  MenuDivider,
  MenuItem,
  NonIdealState,
  Spinner,
  Tooltip,
} from '@blueprintjs/core';
import {
  createVscodeRpcClient,
  isEditableElement,
  readHostClipboard,
  replaceEditableSelection,
  useEditCommands,
  useHistoryStack,
  writeHostClipboard,
} from '@winse/data-viewer/shell';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDefaultGlyphCopy, parseFontPasteIntent } from '../../src/core/fontClipboard';
import {
  generateGlyphCssContent,
  generateGlyphHtmlEntity,
  generateGlyphSvg,
  generateUnicodeEscape,
} from '../../src/core/fontCodegen';
import { FontTablesPanel } from './components/FontTablesPanel';
import { GlyphInspector } from './components/GlyphInspector';
import { ThemedFontViewer } from './components/ThemedFontViewer';
import {
  DEFAULT_OT_FEATURES,
  WATERFALL_PRESETS,
  WaterfallPreview,
} from './components/WaterfallPreview';
import { useFontViewer } from './hooks/useFontViewer';
import type { GlyphSummary } from './types/font';

interface FontStudioSnapshot {
  selectedGlyphIndex: number | null;
  blockId: string;
  searchQuery: string;
  waterfallText: string;
  otFeatures: Record<string, boolean>;
  axisValues: Record<string, number>;
}

const DEFAULT_SNAPSHOT: FontStudioSnapshot = {
  selectedGlyphIndex: 0,
  blockId: 'all',
  searchQuery: '',
  waterfallText: WATERFALL_PRESETS.en,
  otFeatures: { ...DEFAULT_OT_FEATURES },
  axisValues: {},
};

function formatBytes(bytes?: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type ContextMenuState =
  | { kind: 'glyph'; x: number; y: number; glyph: GlyphSummary }
  | {
      kind: 'editable';
      x: number;
      y: number;
      el: HTMLInputElement | HTMLTextAreaElement;
      selStart: number;
      selEnd: number;
      hasSelection: boolean;
      isWaterfall: boolean;
    }
  | { kind: 'canvas'; x: number; y: number; domSelection: string };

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
    lastNotFound,
    setSelectedGlyph,
    loadPage,
    selectBlock,
    switchFace,
    findGlyphByUnicode,
    findGlyphByIndex,
    searchGlyphs,
    glyphSearchResults,
    clearSearch,
  } = useFontViewer();

  const [locale, setLocale] = useState<'zh' | 'en'>(() =>
    (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en',
  );
  const [toast, setToast] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rpc = useMemo(() => createVscodeRpcClient({ defaultTimeoutMs: 10000 }), []);

  const history = useHistoryStack<FontStudioSnapshot>(DEFAULT_SNAPSHOT, 50, 400);
  const snapRef = useRef(history.state);
  snapRef.current = history.state;
  const [searchDraft, setSearchDraft] = useState(history.state.searchQuery);

  useEffect(() => {
    setSearchDraft(history.state.searchQuery);
  }, [history.state.searchQuery]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      rpc.dispose();
    };
  }, [rpc]);

  // Dismiss custom context menu on click outside, scroll, or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  // Reset history stack cleanly whenever a font (or a different .ttc face) finishes loading
  const prevFaceKeyRef = useRef<string>('');
  useEffect(() => {
    if (!info) return;
    const faceKey = `${info.fileName}#${info.faceIndex ?? 0}`;
    if (prevFaceKeyRef.current !== faceKey) {
      prevFaceKeyRef.current = faceKey;
      const defaultAxes = Object.fromEntries(
        (info.variableAxes ?? []).map((a) => [a.tag, a.defaultValue]),
      );
      history.reset(
        {
          selectedGlyphIndex: glyphs[0]?.index ?? 0,
          blockId: 'all',
          searchQuery: '',
          waterfallText: WATERFALL_PRESETS.en,
          otFeatures: { ...DEFAULT_OT_FEATURES },
          axisValues: defaultAxes,
        },
        'Initial',
      );
    }
  }, [info, glyphs, history]);

  // Surface glyph-not-found feedback when pasting a missing character/codepoint
  useEffect(() => {
    if (lastNotFound) {
      showToast(locale === 'zh' ? `未找到字形：${lastNotFound}` : `Glyph not found: ${lastNotFound}`);
    }
  }, [lastNotFound, locale, showToast]);

  // Sync newly located glyph (from paste / search) into history snapshot
  const prevSelectedIdxRef = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedGlyph) return;
    if (
      prevSelectedIdxRef.current !== selectedGlyph.index &&
      snapRef.current.selectedGlyphIndex !== selectedGlyph.index
    ) {
      prevSelectedIdxRef.current = selectedGlyph.index;
      history.pushState(
        { ...snapRef.current, selectedGlyphIndex: selectedGlyph.index },
        `Select #${selectedGlyph.index} (${selectedGlyph.name})`,
      );
    } else {
      prevSelectedIdxRef.current = selectedGlyph.index;
    }
  }, [selectedGlyph, history]);

  // Collapsible & resizable panels state (Left, Bottom, Right)
  const [leftOpen, setLeftOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(215);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightWidth, setRightWidth] = useState(340);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomHeight, setBottomHeight] = useState(210);

  // Collapsible sections inside Right Panel
  const [inspectorExpanded, setInspectorExpanded] = useState(true);
  const [infoExpanded, setInfoExpanded] = useState(false);
  const [tablesExpanded, setTablesExpanded] = useState(false);

  const draggingLeftRef = useRef(false);
  const draggingRightRef = useRef(false);
  const draggingBottomRef = useRef(false);
  const centerColRef = useRef<HTMLDivElement>(null);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (draggingLeftRef.current) {
      const next = Math.max(150, Math.min(420, e.clientX));
      setLeftWidth(next);
    } else if (draggingRightRef.current) {
      const next = Math.max(240, Math.min(620, window.innerWidth - e.clientX));
      setRightWidth(next);
    } else if (draggingBottomRef.current && centerColRef.current) {
      const rect = centerColRef.current.getBoundingClientRect();
      const next = Math.max(110, Math.min(rect.height - 140, rect.bottom - e.clientY));
      setBottomHeight(next);
    }
  }, []);

  const onMouseUp = useCallback(() => {
    if (draggingLeftRef.current || draggingRightRef.current || draggingBottomRef.current) {
      draggingLeftRef.current = false;
      draggingRightRef.current = false;
      draggingBottomRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [onMouseMove, onMouseUp]);

  const startResizeLeft = () => {
    draggingLeftRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };
  const startResizeRight = () => {
    draggingRightRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };
  const startResizeBottom = () => {
    draggingBottomRef.current = true;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  };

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

  const handleCopy = useCallback(
    (text: string, label?: string) => {
      void writeHostClipboard(text, rpc);
      showToast(
        label
          ? locale === 'zh'
            ? `已复制 ${label}`
            : `Copied ${label}`
          : locale === 'zh'
            ? '已复制到剪贴板'
            : 'Copied to clipboard',
      );
    },
    [locale, showToast],
  );

  // Canvas-level Ctrl/Cmd+C: copy active glyph character / U+XXXX / <path>
  const handleCanvasCopy = useCallback(() => {
    if (!selectedGlyph) return;
    const { text, label } = formatDefaultGlyphCopy(selectedGlyph);
    handleCopy(text, label);
  }, [selectedGlyph, handleCopy]);

  // Canvas-level Ctrl/Cmd+V: smart paste -> jump to glyph OR populate Waterfall sample text
  const handleCanvasPaste = useCallback(
    (clipText: string) => {
      const intent = parseFontPasteIntent(clipText);
      if (intent.kind === 'codepoint') {
        findGlyphByUnicode(intent.codePoint);
        const hex = `U+${intent.codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
        showToast(locale === 'zh' ? `定位码点 ${hex}` : `Locate ${hex}`);
      } else if (intent.kind === 'glyphIndex') {
        findGlyphByIndex(intent.index);
        showToast(locale === 'zh' ? `定位字形 #${intent.index}` : `Locate glyph #${intent.index}`);
      } else if (intent.kind === 'waterfallText') {
        setBottomOpen(true);
        history.pushState(
          { ...snapRef.current, waterfallText: intent.text },
          'Paste sample text',
        );
        showToast(locale === 'zh' ? '已粘贴到瀑布流样张' : 'Pasted into Waterfall preview');
      }
    },
    [findGlyphByUnicode, findGlyphByIndex, history, locale, showToast],
  );

  const triggerMenuPaste = useCallback(async () => {
    const clipText = await readHostClipboard(rpc);
    if (clipText) {
      handleCanvasPaste(clipText);
    } else {
      showToast(locale === 'zh' ? '剪贴板为空' : 'Clipboard is empty');
    }
  }, [handleCanvasPaste, locale, showToast]);

  const appendGlyphToWaterfall = useCallback(
    (g: GlyphSummary) => {
      const cp = g.unicode[0];
      if (cp === undefined) return;
      const ch = String.fromCodePoint(cp);
      setBottomOpen(true);
      history.pushState(
        { ...snapRef.current, waterfallText: `${snapRef.current.waterfallText}${ch}` },
        `Append #${g.index}`,
      );
      showToast(locale === 'zh' ? `已追加到瀑布流预览` : `Appended to Waterfall preview`);
    },
    [history, locale, showToast],
  );

  const applySnapshot = useCallback(
    (snap: FontStudioSnapshot) => {
      if (snap.searchQuery.trim()) {
        searchGlyphs(snap.searchQuery);
      } else {
        clearSearch();
      }
      if (snap.blockId !== blockId) {
        selectBlock(snap.blockId);
      }
      if (snap.selectedGlyphIndex !== null && snap.selectedGlyphIndex !== selectedGlyph?.index) {
        const inPage = displayedGlyphs.find((g) => g.index === snap.selectedGlyphIndex);
        if (inPage) {
          prevSelectedIdxRef.current = inPage.index;
          setSelectedGlyph(inPage);
        } else {
          findGlyphByIndex(snap.selectedGlyphIndex);
        }
      }
    },
    [blockId, selectBlock, searchGlyphs, clearSearch, selectedGlyph, displayedGlyphs, setSelectedGlyph, findGlyphByIndex],
  );

  const handleUndo = useCallback(() => {
    const res = history.undo();
    if (res) {
      applySnapshot(res.state);
      showToast(`${locale === 'zh' ? '已撤销' : 'Undo'}: ${res.label}`);
    }
  }, [history, applySnapshot, locale, showToast]);

  const handleRedo = useCallback(() => {
    const res = history.redo();
    if (res) {
      applySnapshot(res.state);
      showToast(`${locale === 'zh' ? '已重做' : 'Redo'}: ${res.label}`);
    }
  }, [history, applySnapshot, locale, showToast]);

  // Register focus-aware C/V/X/Z/Y & DOM copy/cut/paste commands
  useEditCommands({
    onCopy: handleCanvasCopy,
    onPaste: handleCanvasPaste,
    onUndo: handleUndo,
    onRedo: handleRedo,
    rpc: rpc,
  });

  const handleSelectBlock = (nextBlock: string) => {
    clearSearch();
    selectBlock(nextBlock);
    history.pushState(
      { ...snapRef.current, blockId: nextBlock, searchQuery: '' },
      `Block: ${nextBlock}`,
    );
  };

  const commitSearchQuery = (nextQuery: string) => {
    if (nextQuery === snapRef.current.searchQuery) return;
    history.pushState(
      { ...snapRef.current, searchQuery: nextQuery },
      nextQuery.trim() ? `Search "${nextQuery}"` : 'Clear search',
    );
  };

  const handleSelectGlyphCard = (g: GlyphSummary) => {
    prevSelectedIdxRef.current = g.index;
    setSelectedGlyph(g);
    history.pushState(
      { ...snapRef.current, selectedGlyphIndex: g.index },
      `Select #${g.index} (${g.name})`,
    );
  };

  const clampMenuPos = (clientX: number, clientY: number, menuWidth: number, menuHeight: number) => ({
    x: Math.min(clientX, Math.max(8, window.innerWidth - menuWidth - 8)),
    y: Math.min(clientY, Math.max(8, window.innerHeight - menuHeight - 8)),
  });

  const handleGlyphContextMenu = (e: React.MouseEvent, g: GlyphSummary) => {
    e.preventDefault();
    e.stopPropagation();
    handleSelectGlyphCard(g);
    const { x, y } = clampMenuPos(e.clientX, e.clientY, 224, 300);
    setContextMenu({ kind: 'glyph', x, y, glyph: g });
  };

  const handleShellContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const target = e.target as HTMLElement | null;
    if (
      target &&
      isEditableElement(target) &&
      (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
    ) {
      const selStart = target.selectionStart ?? target.value.length;
      const selEnd = target.selectionEnd ?? target.value.length;
      const isWaterfall = Boolean(target.dataset.waterfallInput);
      const { x, y } = clampMenuPos(e.clientX, e.clientY, 220, isWaterfall ? 275 : 240);
      setContextMenu({
        kind: 'editable',
        x,
        y,
        el: target,
        selStart,
        selEnd,
        hasSelection: selEnd > selStart,
        isWaterfall,
      });
      return;
    }
    const domSelection = window.getSelection()?.toString() ?? '';
    const { x, y } = clampMenuPos(e.clientX, e.clientY, 220, 140);
    setContextMenu({ kind: 'canvas', x, y, domSelection });
  };

  const handleEditableMenuCut = (ctx: Extract<ContextMenuState, { kind: 'editable' }>) => {
    const selected = ctx.el.value.slice(ctx.selStart, ctx.selEnd);
    if (!selected) return;
    void writeHostClipboard(selected, rpc);
    ctx.el.focus();
    ctx.el.setSelectionRange(ctx.selStart, ctx.selEnd);
    replaceEditableSelection(ctx.el, '');
    showToast(locale === 'zh' ? '已剪切' : 'Cut to clipboard');
  };

  const handleEditableMenuCopy = (ctx: Extract<ContextMenuState, { kind: 'editable' }>) => {
    const selected = ctx.el.value.slice(ctx.selStart, ctx.selEnd);
    if (!selected) return;
    void writeHostClipboard(selected, rpc);
    ctx.el.focus();
    ctx.el.setSelectionRange(ctx.selStart, ctx.selEnd);
    showToast(locale === 'zh' ? '已复制到剪贴板' : 'Copied to clipboard');
  };

  const handleEditableMenuPaste = async (ctx: Extract<ContextMenuState, { kind: 'editable' }>) => {
    const clipText = await readHostClipboard(rpc);
    ctx.el.focus();
    if (!clipText) {
      showToast(locale === 'zh' ? '剪贴板为空' : 'Clipboard is empty');
      return;
    }
    ctx.el.setSelectionRange(ctx.selStart, ctx.selEnd);
    replaceEditableSelection(ctx.el, clipText);
    showToast(locale === 'zh' ? '已粘贴' : 'Pasted');
  };

  const handleEditableMenuSelectAll = (ctx: Extract<ContextMenuState, { kind: 'editable' }>) => {
    ctx.el.focus();
    ctx.el.select();
  };

  const handleEditableInsertGlyph = (ctx: Extract<ContextMenuState, { kind: 'editable' }>, g: GlyphSummary) => {
    const cp = g.unicode[0];
    if (cp === undefined) return;
    const ch = String.fromCodePoint(cp);
    ctx.el.focus();
    ctx.el.setSelectionRange(ctx.selStart, ctx.selEnd);
    replaceEditableSelection(ctx.el, ch);
    const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    showToast(locale === 'zh' ? `已插入字形 ${hex}` : `Inserted glyph ${hex}`);
  };

  const handleWaterfallTextChange = (nextText: string, label = 'Edit sample text', coalesceKey?: string) => {
    history.pushState({ ...snapRef.current, waterfallText: nextText }, label, coalesceKey);
  };

  const handleFeatureToggle = (feature: string, enabled: boolean) => {
    const nextFeatures = { ...snapRef.current.otFeatures, [feature]: enabled };
    history.pushState(
      { ...snapRef.current, otFeatures: nextFeatures },
      `${feature}: ${enabled ? 'ON' : 'OFF'}`,
    );
  };

  const handleAxisRelease = (tag: string, val: number) => {
    const nextAxes = { ...snapRef.current.axisValues, [tag]: val };
    history.pushState({ ...snapRef.current, axisValues: nextAxes }, `Axis ${tag}=${val}`);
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
    <div className="fe-shell" onContextMenu={handleShellContextMenu}>
      {/* Full-width 38px Studio Top Bar (Undo/Redo + Panel toggles) */}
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
          {toast && <span className="fe-toast-pill">{toast}</span>}
        </div>

        <div className="fe-topbar-right">
          <div className="fe-history-group">
            <Tooltip
              content={
                history.canUndo && history.undoLabel
                  ? `${locale === 'zh' ? '撤销' : 'Undo'}: ${history.undoLabel}`
                  : locale === 'zh'
                    ? '没有可撤销的操作'
                    : 'Nothing to undo'
              }
              placement="bottom"
              hoverOpenDelay={300}
              compact
            >
              <Button
                small
                minimal
                icon="undo"
                disabled={!history.canUndo}
                onClick={handleUndo}
              />
            </Tooltip>
            <Tooltip
              content={
                history.canRedo && history.redoLabel
                  ? `${locale === 'zh' ? '重做' : 'Redo'}: ${history.redoLabel}`
                  : locale === 'zh'
                    ? '没有可重做的操作'
                    : 'Nothing to redo'
              }
              placement="bottom"
              hoverOpenDelay={300}
              compact
            >
              <Button
                small
                minimal
                icon="redo"
                disabled={!history.canRedo}
                onClick={handleRedo}
              />
            </Tooltip>
          </div>

          <div className="fe-panel-toggles">
            <Button
              small
              minimal
              active={leftOpen}
              icon="panel-table"
              onClick={() => setLeftOpen((v) => !v)}
              title={locale === 'zh' ? '切换左侧分区栏' : 'Toggle Unicode Blocks sidebar'}
            >
              {locale === 'zh' ? '分区' : 'Blocks'}
            </Button>
            <Button
              small
              minimal
              active={bottomOpen}
              icon="align-left"
              onClick={() => setBottomOpen((v) => !v)}
              title={locale === 'zh' ? '切换底部瀑布流预览' : 'Toggle Waterfall bottom panel'}
            >
              {locale === 'zh' ? '瀑布流' : 'Waterfall'}
            </Button>
            <Button
              small
              minimal
              active={rightOpen}
              icon="panel-stats"
              onClick={() => setRightOpen((v) => !v)}
              title={locale === 'zh' ? '切换右侧检视与表信息面板' : 'Toggle Inspector & Tables right panel'}
            >
              {locale === 'zh' ? '详情与表' : 'Inspector & Info'}
            </Button>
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

      {/* Main Single-Canvas Studio Body */}
      <div className="fe-body">
        {/* Left Resizable & Collapsible Sidebar: Search + Unicode Blocks */}
        {leftOpen && (
          <>
            <aside className="fe-sidebar" style={{ width: leftWidth }}>
              <div className="fe-drawer-header">
                <div className="fe-drawer-title">
                  <Icon icon="panel-table" size={12} />
                  <span>{locale === 'zh' ? 'Unicode 分区' : 'Unicode Blocks'}</span>
                </div>
                <Button
                  small
                  minimal
                  icon="chevron-left"
                  onClick={() => setLeftOpen(false)}
                  title={locale === 'zh' ? '折叠左侧面板' : 'Collapse sidebar'}
                />
              </div>

              <div className="fe-sidebar-search">
                <InputGroup
                  small
                  leftIcon="search"
                  placeholder={locale === 'zh' ? '字符 / U+E001 / 名称…' : 'Char / U+E001 / name…'}
                  value={searchDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSearchDraft(v);
                    searchGlyphs(v);
                  }}
                  onBlur={() => commitSearchQuery(searchDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      commitSearchQuery(searchDraft);
                      (e.currentTarget as HTMLElement).blur();
                    } else if (e.key === 'Escape') {
                      const prev = snapRef.current.searchQuery;
                      setSearchDraft(prev);
                      if (prev.trim()) searchGlyphs(prev);
                      else clearSearch();
                      (e.currentTarget as HTMLElement).blur();
                    }
                  }}
                  rightElement={
                    searchDraft ? (
                      <Button
                        minimal
                        small
                        icon="cross"
                        onClick={() => {
                          setSearchDraft('');
                          clearSearch();
                          commitSearchQuery('');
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
                  onClick={() => handleSelectBlock('all')}
                >
                  <span className="fe-block-name">{locale === 'zh' ? '全部字形' : 'All Glyphs'}</span>
                  <span className="fe-block-count">{glyphCount}</span>
                </button>
                {(info.unicodeBlocks ?? []).map((blk) => (
                  <button
                    key={blk.id}
                    type="button"
                    className={`fe-block-item ${blockId === blk.id && !glyphSearchResults ? 'is-active' : ''}`}
                    onClick={() => handleSelectBlock(blk.id)}
                  >
                    <span className="fe-block-name" title={blk.name}>{blk.name}</span>
                    <span className="fe-block-count">{blk.count}</span>
                  </button>
                ))}
              </div>
            </aside>
            <div
              className="fe-resizer-v"
              role="separator"
              aria-orientation="vertical"
              onMouseDown={startResizeLeft}
            />
          </>
        )}

        {/* Center Column: Glyph Grid (top) + Resizable & Collapsible Waterfall Drawer (bottom) */}
        <div ref={centerColRef} className="fe-center-col">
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
                      onClick={() => handleSelectGlyphCard(g)}
                      onContextMenu={(e) => handleGlyphContextMenu(e, g)}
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
                  <span>{locale === 'zh' ? '每页' : 'Rows'}</span>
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

          {/* Bottom Resizable & Collapsible Waterfall Drawer */}
          {bottomOpen && (
            <>
              <div
                className="fe-resizer-h"
                role="separator"
                aria-orientation="horizontal"
                onMouseDown={startResizeBottom}
              />
              <section className="fe-bottom-drawer" style={{ height: bottomHeight }}>
                <div className="fe-drawer-header">
                  <div className="fe-drawer-title">
                    <Icon icon="align-left" size={12} />
                    <span>{locale === 'zh' ? '瀑布流与 OpenType 预览' : 'Waterfall & OpenType Preview'}</span>
                  </div>
                  <Button
                    small
                    minimal
                    icon="chevron-down"
                    onClick={() => setBottomOpen(false)}
                    title={locale === 'zh' ? '折叠面板' : 'Collapse panel'}
                  />
                </div>
                <div className="fe-drawer-body">
                  <WaterfallPreview
                    fontFamilyCss={`'${previewFamily}', sans-serif`}
                    variableAxes={info.variableAxes}
                    text={history.state.waterfallText}
                    features={history.state.otFeatures}
                    axisValues={history.state.axisValues}
                    onTextChange={handleWaterfallTextChange}
                    onFeatureToggle={handleFeatureToggle}
                    onAxisRelease={handleAxisRelease}
                  />
                </div>
              </section>
            </>
          )}
        </div>

        {/* Right Resizable & Collapsible Dock: Glyph Inspector + Font Info + OpenType Tables */}
        {rightOpen && (
          <>
            <div
              className="fe-resizer-v"
              role="separator"
              aria-orientation="vertical"
              onMouseDown={startResizeRight}
            />
            <aside className="fe-right-dock" style={{ width: rightWidth }}>
              <div className="fe-accordion">
                <button
                  type="button"
                  className="fe-accordion-header"
                  onClick={() => setInspectorExpanded((v) => !v)}
                >
                  <span className="fe-accordion-title">
                    <Icon icon={inspectorExpanded ? 'chevron-down' : 'chevron-right'} size={12} />
                    <span>{locale === 'zh' ? '字形详情检视' : 'Glyph Inspector'}</span>
                  </span>
                  {selectedGlyph && <span className="fe-pill">#{selectedGlyph.index}</span>}
                </button>
                {inspectorExpanded && (
                  <div className="fe-accordion-body">
                    <GlyphInspector glyph={selectedGlyph} info={info} onCopy={handleCopy} locale={locale} />
                  </div>
                )}
              </div>

              <div className="fe-accordion">
                <button
                  type="button"
                  className="fe-accordion-header"
                  onClick={() => setInfoExpanded((v) => !v)}
                >
                  <span className="fe-accordion-title">
                    <Icon icon={infoExpanded ? 'chevron-down' : 'chevron-right'} size={12} />
                    <span>{locale === 'zh' ? '字体元信息' : 'Font Info'}</span>
                  </span>
                  <span className="fe-pill">{(info.format || 'ttf').toUpperCase()}</span>
                </button>
                {infoExpanded && (
                  <div className="fe-accordion-body fe-accordion-pad">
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
                )}
              </div>

              <div className="fe-accordion">
                <button
                  type="button"
                  className="fe-accordion-header"
                  onClick={() => setTablesExpanded((v) => !v)}
                >
                  <span className="fe-accordion-title">
                    <Icon icon={tablesExpanded ? 'chevron-down' : 'chevron-right'} size={12} />
                    <span>{locale === 'zh' ? 'OpenType 表与 @font-face' : 'OpenType Tables & CSS'}</span>
                  </span>
                  <span className="fe-pill">{info.tables?.length ?? 0}</span>
                </button>
                {tablesExpanded && (
                  <div className="fe-accordion-body fe-accordion-pad">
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
            </aside>
          </>
        )}
      </div>

      {/* Unified Custom Right-Click Context Menu (Glyph / Editable Input / Canvas) */}
      {contextMenu && (
        <div
          className="fe-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Menu>
            {contextMenu.kind === 'editable' && (
              <>
                <MenuItem
                  icon="undo"
                  text={locale === 'zh' ? '撤销' : 'Undo'}
                  label="Ctrl/Cmd+Z"
                  onClick={() => {
                    contextMenu.el.focus();
                    document.execCommand?.('undo');
                    setContextMenu(null);
                  }}
                />
                <MenuItem
                  icon="redo"
                  text={locale === 'zh' ? '重做' : 'Redo'}
                  label="Ctrl/Cmd+Y"
                  onClick={() => {
                    contextMenu.el.focus();
                    document.execCommand?.('redo');
                    setContextMenu(null);
                  }}
                />
                <MenuDivider />
                <MenuItem
                  icon="cut"
                  text={locale === 'zh' ? '剪切' : 'Cut'}
                  label="Ctrl/Cmd+X"
                  disabled={!contextMenu.hasSelection}
                  onClick={() => {
                    handleEditableMenuCut(contextMenu);
                    setContextMenu(null);
                  }}
                />
                <MenuItem
                  icon="clipboard"
                  text={locale === 'zh' ? '复制' : 'Copy'}
                  label="Ctrl/Cmd+C"
                  disabled={!contextMenu.hasSelection}
                  onClick={() => {
                    handleEditableMenuCopy(contextMenu);
                    setContextMenu(null);
                  }}
                />
                <MenuItem
                  icon="duplicate"
                  text={locale === 'zh' ? '粘贴' : 'Paste'}
                  label="Ctrl/Cmd+V"
                  onClick={() => {
                    const ctx = contextMenu;
                    setContextMenu(null);
                    void handleEditableMenuPaste(ctx);
                  }}
                />
                <MenuDivider />
                <MenuItem
                  icon="select"
                  text={locale === 'zh' ? '全选' : 'Select All'}
                  label="Ctrl/Cmd+A"
                  onClick={() => {
                    handleEditableMenuSelectAll(contextMenu);
                    setContextMenu(null);
                  }}
                />
                {contextMenu.isWaterfall && selectedGlyph && selectedGlyph.unicode[0] !== undefined && (
                  <>
                    <MenuDivider />
                    <MenuItem
                      icon="add-to-artifact"
                      text={
                        locale === 'zh'
                          ? `插入当前字形 (U+${selectedGlyph.unicode[0].toString(16).toUpperCase().padStart(4, '0')})`
                          : `Insert Selected Glyph (U+${selectedGlyph.unicode[0].toString(16).toUpperCase().padStart(4, '0')})`
                      }
                      onClick={() => {
                        handleEditableInsertGlyph(contextMenu, selectedGlyph);
                        setContextMenu(null);
                      }}
                    />
                  </>
                )}
              </>
            )}
            {contextMenu.kind === 'canvas' && (
              <>
                {contextMenu.domSelection.trim().length > 0 && (
                  <MenuItem
                    icon="clipboard"
                    text={locale === 'zh' ? '复制选中文本' : 'Copy Selection'}
                    label="Ctrl/Cmd+C"
                    onClick={() => {
                      handleCopy(contextMenu.domSelection);
                      setContextMenu(null);
                    }}
                  />
                )}
                {selectedGlyph && (
                  <MenuItem
                    icon="font"
                    text={locale === 'zh' ? '复制当前字形' : 'Copy Selected Glyph'}
                    label="Ctrl/Cmd+C"
                    onClick={() => {
                      handleCanvasCopy();
                      setContextMenu(null);
                    }}
                  />
                )}
                <MenuItem
                  icon="duplicate"
                  text={locale === 'zh' ? '粘贴定位 / 预览' : 'Paste to Locate / Preview'}
                  label="Ctrl/Cmd+V"
                  onClick={() => {
                    setContextMenu(null);
                    void triggerMenuPaste();
                  }}
                />
              </>
            )}
            {contextMenu.kind === 'glyph' && (() => {
              const g = contextMenu.glyph;
              const cp = g.unicode[0];
              const hex = cp !== undefined ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : null;
              const defCopy = formatDefaultGlyphCopy(g);
              return (
                <>
                  <MenuItem
                    icon="clipboard"
                    text={locale === 'zh' ? '复制字符' : 'Copy Character'}
                    label="Ctrl/Cmd+C"
                    onClick={() => {
                      handleCopy(defCopy.text, defCopy.label);
                      setContextMenu(null);
                    }}
                  />
                  {cp !== undefined && hex && (
                    <>
                      <MenuItem
                        icon="tag"
                        text={locale === 'zh' ? `复制 Unicode (${hex})` : `Copy Unicode (${hex})`}
                        onClick={() => {
                          handleCopy(hex, hex);
                          setContextMenu(null);
                        }}
                      />
                      <MenuItem
                        icon="code"
                        text={locale === 'zh' ? '复制 CSS' : 'Copy CSS'}
                        label={generateGlyphCssContent(cp)}
                        onClick={() => {
                          handleCopy(generateGlyphCssContent(cp), 'CSS');
                          setContextMenu(null);
                        }}
                      />
                      <MenuItem
                        icon="code-block"
                        text={locale === 'zh' ? '复制 HTML 实体' : 'Copy HTML Entity'}
                        label={generateGlyphHtmlEntity(cp)}
                        onClick={() => {
                          handleCopy(generateGlyphHtmlEntity(cp), 'HTML');
                          setContextMenu(null);
                        }}
                      />
                      <MenuItem
                        icon="dot"
                        text={locale === 'zh' ? '复制转义码' : 'Copy Escape'}
                        label={generateUnicodeEscape(cp)}
                        onClick={() => {
                          handleCopy(generateUnicodeEscape(cp), hex);
                          setContextMenu(null);
                        }}
                      />
                    </>
                  )}
                  <MenuDivider />
                  <MenuItem
                    icon="media"
                    text={locale === 'zh' ? '复制 SVG' : 'Copy SVG'}
                    onClick={() => {
                      handleCopy(generateGlyphSvg(g, upm, ascent, descent), 'SVG');
                      setContextMenu(null);
                    }}
                  />
                  <MenuItem
                    icon="draw"
                    text={locale === 'zh' ? '复制 <path>' : 'Copy <path>'}
                    onClick={() => {
                      handleCopy(g.svgPath, '<path>');
                      setContextMenu(null);
                    }}
                  />
                  <MenuDivider />
                  {cp !== undefined && (
                    <MenuItem
                      icon="add-to-artifact"
                      text={locale === 'zh' ? '追加到瀑布流预览' : 'Append to Waterfall'}
                      onClick={() => {
                        appendGlyphToWaterfall(g);
                        setContextMenu(null);
                      }}
                    />
                  )}
                  <MenuItem
                    icon="duplicate"
                    text={locale === 'zh' ? '粘贴定位 / 预览' : 'Paste to Locate / Preview'}
                    label="Ctrl/Cmd+V"
                    onClick={() => {
                      void triggerMenuPaste();
                      setContextMenu(null);
                    }}
                  />
                </>
              );
            })()}
          </Menu>
        </div>
      )}
    </div>
  );
};

const App: React.FC = () => (
  <ThemedFontViewer>
    <FontStudioApp />
  </ThemedFontViewer>
);

export default App;
