/// <reference lib="webworker" />

interface WasmExports {
  default: () => Promise<void>;
  engine_version: () => string;
  file_thumbnail: (bytes: Uint8Array, maxSide: number) => { width: number; height: number; rgba: () => Uint8Array };
  digital_id_info: (bytes: Uint8Array, password: string) => string;
  detect_scan_corners: (bytes: Uint8Array) => Float64Array | undefined;
  preview_scan_look: (rgb: Uint8Array, w: number, h: number, look: string, level: number) => Uint8Array;
  LeafbindWebSession: new () => WasmSession;
}

interface WasmSession {
  open: (name: string, bytes: Uint8Array, password?: string) => string;
  close: (doc: bigint) => void;
  document: (doc: bigint) => string;
  outline: (doc: bigint) => string;
  render_page: (
    doc: bigint,
    page: number,
    scale: number,
    hasTile: boolean,
    tx: number,
    ty: number,
    tw: number,
    th: number
  ) => { width: number; height: number; rgba: () => Uint8Array };
  save_bytes: (doc: bigint) => Uint8Array;
  save_full_bytes: (doc: bigint) => Uint8Array;
  undo: (doc: bigint) => string;
  redo: (doc: bigint) => string;
  links: (doc: bigint, page: number) => string;
  comments: (doc: bigint) => string;
  widgets: (doc: bigint) => string;
  attachments: (doc: bigint) => string;
  attachment_bytes: (doc: bigint, index: number) => Uint8Array;
  sound_wav_bytes: (doc: bigint, page: number, index: number) => Uint8Array;
  signer_certificate: (doc: bigint, field: string) => Uint8Array;
  release_memory: () => void;
  word_at: (doc: bigint, page: number, x: number, y: number, slop: number) => string;
  nearest_glyph: (doc: bigint, page: number, x: number, y: number) => number;
  glyph_count: (doc: bigint, page: number) => number;
  text_rects: (doc: bigint, page: number, start: number, end: number) => Float32Array;
  glyph_rect: (doc: bigint, page: number, index: number) => Float32Array;
  text_of: (doc: bigint, page: number, start: number, end: number) => string;
  reading_blocks: (doc: bigint, page: number) => string;
  page_plain_text: (doc: bigint, page: number) => string;
  find_in_page: (doc: bigint, page: number, query: string, cs: boolean, ww: boolean) => string;
  sign_with_pkcs12: (doc: bigint, p12: Uint8Array, password: string, optsJson: string) => Uint8Array;
  load_ocr_models: (det: Uint8Array, rec: Uint8Array) => void;
  ocr_ready: () => boolean;
  run_ocr_page: (doc: bigint, page: number, dpi: number) => number;
  create_blank: (w: number, h: number, pages: number) => Uint8Array;
  create_from_text: (title: string, text: string) => Uint8Array;
  create_from_office: (name: string, bytes: Uint8Array) => Uint8Array;
  create_from_images: (imagesJson: string) => Uint8Array;
  combine_pdfs: (sourcesJson: string) => Uint8Array;
  extract_pages: (doc: bigint, pages: Uint32Array) => Uint8Array;
  compress: (doc: bigint) => Uint8Array;
  export_image: (doc: bigint, page: number, dpi: number, format: string, quality: number) => Uint8Array;
  export_data: (doc: bigint, format: string, comments: boolean, fields: boolean) => Uint8Array;
  export_text: (doc: bigint) => string;
  export_office: (doc: bigint, format: string) => Uint8Array;
  apply_action: (doc: bigint, actionJson: string) => string;
}

let wasmMod: WasmExports | null = null;
let session: WasmSession | null = null;

async function ensureReady(): Promise<{ mod: WasmExports; ses: WasmSession }> {
  if (wasmMod && session) return { mod: wasmMod, ses: session };
  const wasmPath = '/wasm/leafbind_web.js';
  try {
    const loaded = (await import(/* @vite-ignore */ wasmPath)) as WasmExports;
    await loaded.default();
    wasmMod = loaded;
    session = new loaded.LeafbindWebSession();
    return { mod: wasmMod, ses: session };
  } catch {
    throw new Error('WASM_NOT_BUILT');
  }
}

self.onmessage = async (ev: MessageEvent<{ id: number; method: string; args: unknown[] }>) => {
  const { id, method, args } = ev.data;
  try {
    const { mod, ses } = await ensureReady();
    let result: unknown;
    switch (method) {
      case 'ping':
        result = { ready: true, version: mod.engine_version() };
        break;
      case 'file_thumbnail': {
        const img = mod.file_thumbnail(args[0] as Uint8Array, args[1] as number);
        result = { width: img.width, height: img.height, rgba: img.rgba() };
        break;
      }
      case 'digital_id_info':
        result = JSON.parse(mod.digital_id_info(args[0] as Uint8Array, args[1] as string));
        break;
      case 'detect_scan_corners':
        result = mod.detect_scan_corners(args[0] as Uint8Array) ?? null;
        break;
      case 'preview_scan_look':
        result = mod.preview_scan_look(
          args[0] as Uint8Array,
          args[1] as number,
          args[2] as number,
          args[3] as string,
          args[4] as number
        );
        break;
      case 'open':
        result = JSON.parse(ses.open(args[0] as string, args[1] as Uint8Array, args[2] as string | undefined));
        break;
      case 'close':
        ses.close(BigInt(args[0] as number));
        result = true;
        break;
      case 'document':
        result = JSON.parse(ses.document(BigInt(args[0] as number)));
        break;
      case 'outline':
        result = JSON.parse(ses.outline(BigInt(args[0] as number)));
        break;
      case 'render_page': {
        const [doc, page, scale, tile] = args as [number, number, number, { x: number; y: number; w: number; h: number } | null];
        const img = ses.render_page(
          BigInt(doc),
          page,
          scale,
          Boolean(tile),
          tile?.x ?? 0,
          tile?.y ?? 0,
          tile?.w ?? 0,
          tile?.h ?? 0
        );
        result = { width: img.width, height: img.height, rgba: img.rgba() };
        break;
      }
      case 'save_bytes':
        result = ses.save_bytes(BigInt(args[0] as number));
        break;
      case 'save_full_bytes':
        result = ses.save_full_bytes(BigInt(args[0] as number));
        break;
      case 'undo':
        result = ses.undo(BigInt(args[0] as number));
        break;
      case 'redo':
        result = ses.redo(BigInt(args[0] as number));
        break;
      case 'links':
        result = JSON.parse(ses.links(BigInt(args[0] as number), args[1] as number));
        break;
      case 'comments':
        result = JSON.parse(ses.comments(BigInt(args[0] as number)));
        break;
      case 'widgets':
        result = JSON.parse(ses.widgets(BigInt(args[0] as number)));
        break;
      case 'attachments':
        result = JSON.parse(ses.attachments(BigInt(args[0] as number)));
        break;
      case 'attachment_bytes':
        result = ses.attachment_bytes(BigInt(args[0] as number), args[1] as number);
        break;
      case 'sound_wav_bytes':
        result = ses.sound_wav_bytes(BigInt(args[0] as number), args[1] as number, args[2] as number);
        break;
      case 'signer_certificate':
        result = ses.signer_certificate(BigInt(args[0] as number), args[1] as string);
        break;
      case 'word_at':
        result = JSON.parse(ses.word_at(BigInt(args[0] as number), args[1] as number, args[2] as number, args[3] as number, args[4] as number));
        break;
      case 'text_of':
        result = ses.text_of(BigInt(args[0] as number), args[1] as number, args[2] as number, args[3] as number);
        break;
      case 'reading_blocks':
        result = JSON.parse(ses.reading_blocks(BigInt(args[0] as number), args[1] as number));
        break;
      case 'find_in_page':
        result = JSON.parse(ses.find_in_page(BigInt(args[0] as number), args[1] as number, args[2] as string, args[3] as boolean, args[4] as boolean));
        break;
      case 'sign_with_pkcs12':
        result = ses.sign_with_pkcs12(BigInt(args[0] as number), args[1] as Uint8Array, args[2] as string, JSON.stringify(args[3]));
        break;
      case 'load_ocr_models':
        ses.load_ocr_models(args[0] as Uint8Array, args[1] as Uint8Array);
        result = true;
        break;
      case 'ocr_ready':
        result = ses.ocr_ready();
        break;
      case 'run_ocr_page':
        result = ses.run_ocr_page(BigInt(args[0] as number), args[1] as number, args[2] as number);
        break;
      case 'create_blank':
        result = ses.create_blank(args[0] as number, args[1] as number, args[2] as number);
        break;
      case 'create_from_text':
        result = ses.create_from_text(args[0] as string, args[1] as string);
        break;
      case 'create_from_office':
        result = ses.create_from_office(args[0] as string, args[1] as Uint8Array);
        break;
      case 'create_from_images':
        result = ses.create_from_images(JSON.stringify(args[0]));
        break;
      case 'combine_pdfs':
        result = ses.combine_pdfs(JSON.stringify(args[0]));
        break;
      case 'extract_pages':
        result = ses.extract_pages(BigInt(args[0] as number), new Uint32Array(args[1] as number[]));
        break;
      case 'compress':
        result = ses.compress(BigInt(args[0] as number));
        break;
      case 'export_image':
        result = ses.export_image(BigInt(args[0] as number), args[1] as number, args[2] as number, args[3] as string, args[4] as number);
        break;
      case 'export_data':
        result = ses.export_data(BigInt(args[0] as number), args[1] as string, args[2] as boolean, args[3] as boolean);
        break;
      case 'export_text':
        result = ses.export_text(BigInt(args[0] as number));
        break;
      case 'export_office':
        result = ses.export_office(BigInt(args[0] as number), args[1] as string);
        break;
      case 'apply_action':
        result = JSON.parse(ses.apply_action(BigInt(args[0] as number), JSON.stringify(args[1])));
        break;
      case 'release_memory':
        ses.release_memory();
        result = true;
        break;
      default:
        throw new Error(`Unknown worker method: ${method}`);
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
