export interface PageInfo {
  width: number;
  height: number;
  label: string;
  rotation: number;
}

export interface DocumentInfo {
  id: number;
  name: string;
  pages: PageInfo[];
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
  creator: string | null;
  producer: string | null;
  created: string | null;
  modified: string | null;
  pdf_version: string;
  file_size: number;
  encrypted: boolean;
  tagged: boolean;
  read_only_reason: string | null;
  allows_printing: boolean;
  allows_copying: boolean;
  allows_annotation: boolean;
  allows_form_filling: boolean;
  allows_assembly: boolean;
  dirty: boolean;
  undo: string | null;
  redo: string | null;
  fields: number;
  has_outline: boolean;
  attachments: number;
  signed: boolean;
  comments_hidden: boolean;
  generation: number;
}

export interface OutlineEntry {
  title: string;
  level: number;
  page: number | null;
  children: number;
}

export interface TextRange {
  page: number;
  start: number;
  end: number;
}

export interface ReadingBlock {
  text: string;
  range: TextRange;
  glyph_of_char: number[];
}

export interface SearchHit {
  range: TextRange;
  rects: number[];
  context: string;
}

export interface LinkInfo {
  rect: number[];
  uri: string | null;
  page: number | null;
  top: number | null;
}

export interface CommentInfo {
  page: number;
  index: number;
  subtype: string;
  kind: string;
  author: string | null;
  contents: string | null;
  modified: string | null;
  rect: number[];
  color: number | null;
  name: string | null;
  reply_to: string | null;
  state: string | null;
  locked: boolean;
  fill_sign: boolean;
  opacity: number;
  width: number | null;
}

export interface WidgetInfo {
  field: string;
  kind: 'text' | 'checkbox' | 'radio' | 'button' | 'combo' | 'list' | 'signature';
  page: number;
  rect: number[];
  export: string | null;
  on: boolean;
  value: string | null;
  options: string[];
  read_only: boolean;
  multiline: boolean;
  password: boolean;
  max_length: number | null;
  editable: boolean;
  multi_select: boolean;
}

export interface AttachmentInfo {
  name: string;
  description: string | null;
  size: number | null;
  on_page: boolean;
}

export interface DigitalIdInfo {
  name: string;
  issuer: string;
  email: string | null;
  valid_from: number;
  valid_to: number;
  self_signed: boolean;
  sha256: string;
  algorithm: string;
  requires_external_signer: boolean;
  problem: string | null;
}

export interface RenderedBitmap {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export type ThemeChoice = 'system' | 'light' | 'dark';
export type PageMode = 'continuous' | 'single';
export type SpreadMode = 'none' | 'two' | 'twocover';
export type LocaleCode = 'en' | 'ar' | 'de' | 'es' | 'fr' | 'it' | 'pt-BR' | 'sk';
export type HomeTab = 'home' | 'files' | 'tools' | 'search';
export type QuickToolId =
  | 'edit'
  | 'comment'
  | 'highlight'
  | 'draw'
  | 'eraser'
  | 'fill_sign'
  | 'export'
  | 'more'
  | 'read_aloud'
  | 'voice'
  | 'note'
  | 'stamp';

export interface StoredFileEntry {
  key: string;
  name: string;
  size: number;
  lastOpened: number;
  starred: boolean;
  location: string;
  thumbDataUrl?: string;
  source: 'recent' | 'saved' | 'folder';
}

export interface UserBookmark {
  id: string;
  fileKey: string;
  page: number;
  label: string;
  createdAt: number;
}

export interface StoredDigitalId {
  id: string;
  info: DigitalIdInfo;
  p12Bytes: ArrayBuffer;
  addedAt: number;
}

export interface AppPreferences {
  theme: ThemeChoice;
  eInk: boolean;
  nightMode: boolean;
  pageMode: PageMode;
  spread: SpreadMode;
  authorName: string;
  locale: LocaleCode;
  gridView: boolean;
  showStatusBarInDocs: boolean;
  showSearchCount: boolean;
  enableTwoPagesOnPhone: boolean;
  enableDocumentProperties: boolean;
  stylusScrollsWithFinger: boolean;
  shapeSnap: boolean;
  lastImageFormat: 'jpg' | 'png' | 'tif';
  imageExportDpi: 200 | 300;
  imageExportQuality: 90 | 100;
  quickToolbar: QuickToolId[];
}

export const DEFAULT_PREFS: AppPreferences = {
  theme: 'system',
  eInk: false,
  nightMode: false,
  pageMode: 'continuous',
  spread: 'none',
  authorName: '',
  locale: 'en',
  gridView: false,
  showStatusBarInDocs: true,
  showSearchCount: true,
  enableTwoPagesOnPhone: true,
  enableDocumentProperties: true,
  stylusScrollsWithFinger: true,
  shapeSnap: true,
  lastImageFormat: 'jpg',
  imageExportDpi: 200,
  imageExportQuality: 90,
  quickToolbar: ['edit', 'comment', 'highlight', 'draw', 'fill_sign', 'export', 'more']
};
