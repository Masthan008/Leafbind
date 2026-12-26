import type {
  AttachmentInfo,
  CommentInfo,
  DigitalIdInfo,
  DocumentInfo,
  LinkInfo,
  OutlineEntry,
  ReadingBlock,
  RenderedBitmap,
  SearchHit,
  TextRange,
  WidgetInfo
} from '../types/leafbind';
import { loadOcrModelBytes } from './ocr';
import { uint8ToBase64 } from './audio';

/**
 * Serialized RPC client over the dedicated Leafbind WASM Web Worker,
 * mirroring Android's `Engine.kt` session dispatcher.
 */
class LeafbindEngineClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  public ready = false;
  public version = '0.18.1';
  public unavailableReason: string | null = null;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const slot = this.pending.get(ev.data.id);
        if (!slot) return;
        this.pending.delete(ev.data.id);
        if (ev.data.ok) slot.resolve(ev.data.result);
        else slot.reject(new Error(ev.data.error ?? 'Engine call failed'));
      };
      this.worker.onerror = (ev) => {
        for (const slot of this.pending.values()) slot.reject(new Error(ev.message || 'Worker error'));
        this.pending.clear();
      };
    }
    return this.worker;
  }

  private call<T>(method: string, ...args: unknown[]): Promise<T> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      worker.postMessage({ id, method, args });
    });
  }

  async init(): Promise<{ ready: boolean; version: string }> {
    try {
      const res = await this.call<{ ready: boolean; version: string }>('ping');
      this.ready = res.ready;
      this.version = res.version;
      this.unavailableReason = null;
      return res;
    } catch (e) {
      this.ready = false;
      this.unavailableReason = e instanceof Error ? e.message : String(e);
      return { ready: false, version: this.version };
    }
  }

  open(name: string, bytes: Uint8Array, password?: string): Promise<DocumentInfo> {
    return this.call('open', name, bytes, password);
  }
  close(doc: number): Promise<void> {
    return this.call('close', doc);
  }
  document(doc: number): Promise<DocumentInfo> {
    return this.call('document', doc);
  }
  outline(doc: number): Promise<OutlineEntry[]> {
    return this.call('outline', doc);
  }
  async renderPage(
    doc: number,
    page: number,
    scale: number,
    tile: { x: number; y: number; w: number; h: number } | null = null
  ): Promise<RenderedBitmap> {
    const raw = await this.call<{ width: number; height: number; rgba: Uint8Array }>('render_page', doc, page, scale, tile);
    return { width: raw.width, height: raw.height, rgba: new Uint8ClampedArray(raw.rgba) };
  }
  async fileThumbnail(bytes: Uint8Array, maxSide = 160): Promise<RenderedBitmap> {
    const raw = await this.call<{ width: number; height: number; rgba: Uint8Array }>('file_thumbnail', bytes, maxSide);
    return { width: raw.width, height: raw.height, rgba: new Uint8ClampedArray(raw.rgba) };
  }
  saveBytes(doc: number): Promise<Uint8Array> {
    return this.call('save_bytes', doc);
  }
  saveFullBytes(doc: number): Promise<Uint8Array> {
    return this.call('save_full_bytes', doc);
  }
  undo(doc: number): Promise<string> {
    return this.call('undo', doc);
  }
  redo(doc: number): Promise<string> {
    return this.call('redo', doc);
  }
  links(doc: number, page: number): Promise<LinkInfo[]> {
    return this.call('links', doc, page);
  }
  comments(doc: number): Promise<CommentInfo[]> {
    return this.call('comments', doc);
  }
  widgets(doc: number): Promise<WidgetInfo[]> {
    return this.call('widgets', doc);
  }
  attachments(doc: number): Promise<AttachmentInfo[]> {
    return this.call('attachments', doc);
  }
  attachmentBytes(doc: number, index: number): Promise<Uint8Array> {
    return this.call('attachment_bytes', doc, index);
  }
  soundWavBytes(doc: number, page: number, index: number): Promise<Uint8Array> {
    return this.call('sound_wav_bytes', doc, page, index);
  }
  signerCertificate(doc: number, field: string): Promise<Uint8Array> {
    return this.call('signer_certificate', doc, field);
  }
  wordAt(doc: number, page: number, x: number, y: number, slop = 6): Promise<TextRange | null> {
    return this.call('word_at', doc, page, x, y, slop);
  }
  textOf(doc: number, page: number, start: number, end: number): Promise<string> {
    return this.call('text_of', doc, page, start, end);
  }
  readingBlocks(doc: number, page: number): Promise<ReadingBlock[]> {
    return this.call('reading_blocks', doc, page);
  }
  findInPage(doc: number, page: number, query: string, cs = false, ww = false): Promise<SearchHit[]> {
    return this.call('find_in_page', doc, page, query, cs, ww);
  }
  digitalIdInfo(bytes: Uint8Array, password: string): Promise<DigitalIdInfo> {
    return this.call('digital_id_info', bytes, password);
  }
  signWithPkcs12(
    doc: number,
    p12Bytes: Uint8Array,
    password: string,
    opts: { field?: string; page: number; rect?: [number, number, number, number]; reason?: string; location?: string; certify?: number }
  ): Promise<Uint8Array> {
    return this.call('sign_with_pkcs12', doc, p12Bytes, password, opts);
  }
  async ensureOcrLoaded(onStatus?: (msg: string) => void): Promise<void> {
    const ready = await this.call<boolean>('ocr_ready');
    if (ready) return;
    const { det, rec } = await loadOcrModelBytes(onStatus);
    onStatus?.('Initializing offline OCR engine…');
    await this.call('load_ocr_models', det, rec);
  }
  runOcrPage(doc: number, page: number, dpi = 240): Promise<number> {
    return this.call('run_ocr_page', doc, page, dpi);
  }
  createBlank(width: number, height: number, pages: number): Promise<Uint8Array> {
    return this.call('create_blank', width, height, pages);
  }
  createFromText(title: string, text: string): Promise<Uint8Array> {
    return this.call('create_from_text', title, text);
  }
  createFromOffice(name: string, bytes: Uint8Array): Promise<Uint8Array> {
    return this.call('create_from_office', name, bytes);
  }
  createFromImages(items: Array<{ name: string; bytes: Uint8Array }>): Promise<Uint8Array> {
    const encoded = items.map((i) => [i.name, uint8ToBase64(i.bytes)]);
    return this.call('create_from_images', encoded);
  }
  combinePdfs(items: Array<{ name: string; bytes: Uint8Array }>): Promise<Uint8Array> {
    const encoded = items.map((i) => [i.name, uint8ToBase64(i.bytes)]);
    return this.call('combine_pdfs', encoded);
  }
  extractPages(doc: number, pages: number[]): Promise<Uint8Array> {
    return this.call('extract_pages', doc, pages);
  }
  compress(doc: number): Promise<Uint8Array> {
    return this.call('compress', doc);
  }
  exportImage(doc: number, page: number, dpi: number, format: 'png' | 'jpg' | 'jpeg' | 'tif' | 'tiff', quality = 90): Promise<Uint8Array> {
    return this.call('export_image', doc, page, dpi, format, quality);
  }
  exportData(doc: number, format: 'csv' | 'tsv' | 'xml' | 'xfdf' | 'fdf', comments: boolean, fields: boolean): Promise<Uint8Array> {
    return this.call('export_data', doc, format, comments, fields);
  }
  exportText(doc: number): Promise<string> {
    return this.call('export_text', doc);
  }
  exportOffice(doc: number, format: 'docx' | 'xlsx' | 'pptx' | 'rtf' | 'html' | 'md'): Promise<Uint8Array> {
    return this.call('export_office', doc, format);
  }
  applyAction(doc: number, action: Record<string, unknown>): Promise<DocumentInfo> {
    return this.call('apply_action', doc, action);
  }
  detectScanCorners(bytes: Uint8Array): Promise<number[] | null> {
    return this.call('detect_scan_corners', bytes);
  }
  previewScanLook(rgb: Uint8Array, w: number, h: number, look: string, level: number): Promise<Uint8Array> {
    return this.call('preview_scan_look', rgb, w, h, look, level);
  }
  releaseMemory(): Promise<void> {
    return this.call('release_memory');
  }
}

export const engine = new LeafbindEngineClient();

export function bitmapToDataUrl(bmp: RenderedBitmap): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, bmp.width);
  canvas.height = Math.max(1, bmp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const data = new ImageData(new Uint8ClampedArray(bmp.rgba), bmp.width, bmp.height);
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
}
