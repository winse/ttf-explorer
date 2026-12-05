import * as vscode from 'vscode';
import type {
  ContourPoint,
  EnhancedFontInfo,
  EnhancedGlyphSummary,
  OpenTypeTableRecord,
  SupportedFontFormat,
  UnicodeBlockStat,
  VariableFontAxis,
} from '../core/FontEngine';

export type {
  ContourPoint,
  OpenTypeTableRecord,
  SupportedFontFormat,
  UnicodeBlockStat,
  VariableFontAxis,
};

export type GlyphSummary = EnhancedGlyphSummary;
export type FontInfo = EnhancedFontInfo;

export interface FontDataPayload {
  info: FontInfo;
  fontBase64: string;
  glyphCount: number;
  totalGlyphs: number;
  page: number;
  pageSize: number;
  totalPages: number;
  blockId: string;
  glyphs: GlyphSummary[];
}

export interface CachedFontData {
  info: FontInfo;
  fontBase64: string;
  glyphCount: number;
}

export interface MessageHandlerContext {
  panel: vscode.WebviewPanel;
  extensionUri: vscode.Uri;
  filePath?: string;
  context: vscode.ExtensionContext;
  fontProcessor: import('../webview/FontProcessor').FontProcessor;
}

declare global {
  interface Window {
    vscode?: {
      postMessage: (message: unknown) => void;
    };
  }
}

export {};
