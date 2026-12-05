import * as vscode from 'vscode';
import { MessageHandlerContext } from '../types/font';

export class MessageHandler {
  public handle(message: { type: string; [key: string]: unknown }, context: MessageHandlerContext): void {
    const { type } = message;

    switch (type) {
      case 'rpc.request':
        this.handleRpcRequest(message as unknown as { requestId: string; method: string; params?: any }, context);
        break;
      case 'rpc.cancel':
        break;
      case 'getFontData':
        this.handleGetFontData(message as { faceIndex?: number; pageSize?: number }, context);
        break;
      case 'getGlyphPage':
        this.handleGetGlyphPage(
          message as { page?: number; pageSize?: number; blockId?: string; faceIndex?: number },
          context,
        );
        break;
      case 'findGlyphByUnicode':
        this.handleFindGlyphByUnicode(message as { codePoint?: number; faceIndex?: number }, context);
        break;
      case 'findGlyphByIndex':
        this.handleFindGlyphByIndex(message as { index?: number; faceIndex?: number }, context);
        break;
      case 'searchGlyphs':
        this.handleSearchGlyphs(message as { query?: string; faceIndex?: number }, context);
        break;
      case 'copyToClipboard':
        this.copyToClipboard(String(message.data ?? ''), context);
        break;
      case 'showNotification':
        vscode.window.showInformationMessage(String(message.message ?? ''));
        break;
      default:
        break;
    }
  }

  private async handleRpcRequest(
    message: { requestId: string; method: string; params?: any },
    context: MessageHandlerContext,
  ): Promise<void> {
    const { requestId, method, params } = message;
    try {
      if (method === 'clipboard.write') {
        await vscode.env.clipboard.writeText(String(params?.text ?? ''));
        context.panel.webview.postMessage({ type: 'rpc.response', requestId, result: { ok: true } });
        return;
      }
      if (method === 'clipboard.read') {
        const text = await vscode.env.clipboard.readText();
        context.panel.webview.postMessage({ type: 'rpc.response', requestId, result: { text } });
        return;
      }
      context.panel.webview.postMessage({
        type: 'rpc.response',
        requestId,
        error: { code: 'UNSUPPORTED', message: `Unsupported RPC method: ${method}` },
      });
    } catch (error: unknown) {
      context.panel.webview.postMessage({
        type: 'rpc.response',
        requestId,
        error: { code: 'HOST_ERROR', message: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  private async handleGetFontData(
    message: { faceIndex?: number; pageSize?: number },
    context: MessageHandlerContext,
  ): Promise<void> {
    if (!context.filePath) {
      context.panel.webview.postMessage({
        type: 'error',
        message: 'No file path available. Please open a font file first.',
      });
      return;
    }

    try {
      context.panel.webview.postMessage({ type: 'loading', message: 'Reading font file…' });
      const config = vscode.workspace.getConfiguration('ttf-explorer');
      const pageSize = message.pageSize ?? config.get<number>('glyphPageSize', 120);
      const faceIndex = typeof message.faceIndex === 'number' ? message.faceIndex : 0;
      const payload = await context.fontProcessor.processFile(context.filePath, 0, pageSize, 'all', faceIndex);
      context.panel.webview.postMessage({ type: 'fontData', ...payload });
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : 'Failed to load font file';
      context.panel.webview.postMessage({ type: 'error', message: errMsg });
    }
  }

  private async handleGetGlyphPage(
    message: { page?: number; pageSize?: number; blockId?: string; faceIndex?: number },
    context: MessageHandlerContext,
  ): Promise<void> {
    if (!context.filePath) return;
    try {
      const config = vscode.workspace.getConfiguration('ttf-explorer');
      const pageSize = message.pageSize ?? config.get<number>('glyphPageSize', 120);
      const page = typeof message.page === 'number' ? message.page : 0;
      const blockId = typeof message.blockId === 'string' ? message.blockId : 'all';
      const faceIndex = typeof message.faceIndex === 'number' ? message.faceIndex : 0;
      const payload = await context.fontProcessor.getGlyphPage(context.filePath, page, pageSize, blockId, faceIndex);
      context.panel.webview.postMessage({ type: 'glyphPage', ...payload });
    } catch (error: unknown) {
      const errMessage = error instanceof Error ? error.message : 'Failed to load glyph page';
      context.panel.webview.postMessage({ type: 'error', message: errMessage });
    }
  }

  private async handleFindGlyphByUnicode(
    message: { codePoint?: number; faceIndex?: number },
    context: MessageHandlerContext,
  ): Promise<void> {
    if (!context.filePath || typeof message.codePoint !== 'number') return;
    try {
      const config = vscode.workspace.getConfiguration('ttf-explorer');
      const pageSize = config.get<number>('glyphPageSize', 120);
      const result = await context.fontProcessor.findGlyphByUnicode(
        context.filePath,
        message.codePoint,
        pageSize,
        message.faceIndex ?? 0,
      );
      if (!result) {
        context.panel.webview.postMessage({ type: 'glyphNotFound', codePoint: message.codePoint });
        return;
      }
      context.panel.webview.postMessage({ type: 'glyphFound', ...result });
    } catch (error: unknown) {
      context.panel.webview.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to find glyph',
      });
    }
  }

  private async handleFindGlyphByIndex(
    message: { index?: number; faceIndex?: number },
    context: MessageHandlerContext,
  ): Promise<void> {
    if (!context.filePath || typeof message.index !== 'number') return;
    try {
      const config = vscode.workspace.getConfiguration('ttf-explorer');
      const pageSize = config.get<number>('glyphPageSize', 120);
      const result = await context.fontProcessor.findGlyphByIndex(
        context.filePath,
        message.index,
        pageSize,
        message.faceIndex ?? 0,
      );
      if (!result) {
        context.panel.webview.postMessage({ type: 'glyphNotFound', index: message.index });
        return;
      }
      context.panel.webview.postMessage({ type: 'glyphFound', ...result });
    } catch (error: unknown) {
      context.panel.webview.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to find glyph',
      });
    }
  }

  private async handleSearchGlyphs(
    message: { query?: string; faceIndex?: number },
    context: MessageHandlerContext,
  ): Promise<void> {
    if (!context.filePath) return;
    try {
      const results = await context.fontProcessor.searchGlyphs(
        context.filePath,
        String(message.query ?? ''),
        80,
        message.faceIndex ?? 0,
      );
      context.panel.webview.postMessage({ type: 'glyphSearchResults', query: message.query ?? '', results });
    } catch (error: unknown) {
      context.panel.webview.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to search glyphs',
      });
    }
  }

  private async copyToClipboard(text: string, _context: MessageHandlerContext): Promise<void> {
    await vscode.env.clipboard.writeText(text);
  }
}
