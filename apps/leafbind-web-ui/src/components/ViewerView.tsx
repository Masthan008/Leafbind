import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  Eraser,
  FileDown,
  FilePenLine,
  Highlighter,
  LayoutGrid,
  MessageSquare,
  Mic,
  Moon,
  MoreVertical,
  Paperclip,
  Pause,
  PenLine,
  PenTool,
  Play,
  Printer,
  Redo2,
  Save,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  Undo2,
  Volume2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type {
  AppPreferences,
  AttachmentInfo,
  CommentInfo,
  DocumentInfo,
  OutlineEntry,
  QuickToolId,
  ReadingBlock,
  SearchHit,
  StoredDigitalId,
  UserBookmark,
  WidgetInfo
} from '../types/leafbind';
import { engine } from '../engine/client';
import { VoiceCommentRecorder, playWavBytes, uint8ToBase64 } from '../engine/audio';
import { ReadAloudController } from '../engine/readAloud';
import { snapFreehandStroke, type Point2D } from '../engine/shapeSnap';
import { addBookmark, deleteBookmark, downloadBytes } from '../engine/storage';
import { formatBytes } from '../i18n';

type ActiveMode =
  | 'view'
  | 'draw'
  | 'eraser'
  | 'note'
  | 'voice'
  | 'highlight'
  | 'fill_text'
  | 'fill_check'
  | 'fill_cross'
  | 'signature'
  | 'edit_image'
  | 'edit_freetext';

interface ViewerViewProps {
  doc: DocumentInfo;
  fileKey: string;
  prefs: AppPreferences;
  bookmarks: UserBookmark[];
  digitalIds: StoredDigitalId[];
  onRefreshDoc: () => Promise<void>;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onRefreshBookmarks: () => Promise<void>;
  onSave: (asCopy?: boolean) => Promise<void>;
  onClose: () => void;
  onOpenTool: (tool: string) => void;
  onToast: (msg: string) => void;
  initialMode?: ActiveMode;
}

function PageCanvas({
  docId,
  generation,
  pageIndex,
  widthPt,
  heightPt,
  scale,
  nightMode,
  mode,
  shapeSnap,
  stylusScrollsWithFinger,
  comments,
  widgets,
  searchHits,
  onAddNote,
  onAddVoice,
  onAddInk,
  onEraseInk,
  onAddFreeText,
  onAddFillMark,
  onAddFillText,
  onPlaceSignature,
  onSelectComment,
  onFillWidget
}: {
  docId: number;
  generation: number;
  pageIndex: number;
  widthPt: number;
  heightPt: number;
  scale: number;
  nightMode: boolean;
  mode: ActiveMode;
  shapeSnap: boolean;
  stylusScrollsWithFinger: boolean;
  comments: CommentInfo[];
  widgets: WidgetInfo[];
  searchHits: SearchHit[];
  onAddNote: (page: number, x: number, y: number) => void;
  onAddVoice: (page: number, x: number, y: number) => void;
  onAddInk: (page: number, strokes: Point2D[][]) => void;
  onEraseInk: (page: number, path: Point2D[]) => void;
  onAddFreeText: (page: number, x: number, y: number) => void;
  onAddFillMark: (page: number, x: number, y: number, mark: 'check' | 'cross') => void;
  onAddFillText: (page: number, x: number, y: number) => void;
  onPlaceSignature: (page: number, x: number, y: number) => void;
  onSelectComment: (c: CommentInfo) => void;
  onFillWidget: (w: WidgetInfo) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [liveStroke, setLiveStroke] = useState<Point2D[]>([]);
  const drawingRef = useRef(false);

  const pxW = Math.max(1, Math.round(widthPt * scale));
  const pxH = Math.max(1, Math.round(heightPt * scale));

  useEffect(() => {
    let cancelled = false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderScale = scale * dpr;
    engine
      .renderPage(docId, pageIndex, renderScale)
      .then((bmp) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(bmp.rgba), bmp.width, bmp.height), 0, 0);
      })
      .catch(() => {
        // Ignore transient cancellation or unavailable WASM
      });
    return () => {
      cancelled = true;
    };
  }, [docId, generation, pageIndex, scale]);

  const toPdfPt = (e: React.PointerEvent<HTMLDivElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPt = ((e.clientX - rect.left) / rect.width) * widthPt;
    // PDF user space has y up
    const yPt = heightPt - ((e.clientY - rect.top) / rect.height) * heightPt;
    return [xPt, yPt];
  };

  const isInkMode = mode === 'draw' || mode === 'eraser';

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stylusScrollsWithFinger && isInkMode && e.pointerType === 'touch') return;
    if (isInkMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drawingRef.current = true;
      setLiveStroke([toPdfPt(e)]);
      return;
    }
    const [x, y] = toPdfPt(e);
    if (mode === 'note') onAddNote(pageIndex, x, y);
    else if (mode === 'voice') onAddVoice(pageIndex, x, y);
    else if (mode === 'edit_freetext') onAddFreeText(pageIndex, x, y);
    else if (mode === 'fill_check') onAddFillMark(pageIndex, x, y, 'check');
    else if (mode === 'fill_cross') onAddFillMark(pageIndex, x, y, 'cross');
    else if (mode === 'fill_text') onAddFillText(pageIndex, x, y);
    else if (mode === 'signature') onPlaceSignature(pageIndex, x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingRef.current) return;
    setLiveStroke((prev) => [...prev, toPdfPt(e)]);
  };

  const onPointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const finalStroke = mode === 'draw' && shapeSnap ? snapFreehandStroke(liveStroke) : liveStroke;
    setLiveStroke([]);
    if (finalStroke.length < 2) return;
    if (mode === 'draw') onAddInk(pageIndex, [finalStroke]);
    else if (mode === 'eraser') onEraseInk(pageIndex, finalStroke);
  };

  const viewYFromPdfY = (yPt: number) => (heightPt - yPt) * scale;

  return (
    <div className={`page-frame ${nightMode ? 'night' : ''}`} style={{ width: pxW, height: pxH }}>
      <canvas ref={canvasRef} className="pdf-layer" style={{ width: pxW, height: pxH, display: 'block' }} />

      {/* Search highlights */}
      {searchHits.map((hit, hi) => {
        const elems = [];
        for (let i = 0; i + 3 < hit.rects.length; i += 4) {
          const [x0, y0, x1, y1] = [hit.rects[i], hit.rects[i + 1], hit.rects[i + 2], hit.rects[i + 3]];
          elems.push(
            <div
              key={`${hi}-${i}`}
              style={{
                position: 'absolute',
                left: x0 * scale,
                top: y0 * scale,
                width: Math.max(2, (x1 - x0) * scale),
                height: Math.max(2, (y1 - y0) * scale),
                background: 'rgba(250, 204, 21, 0.45)',
                pointerEvents: 'none'
              }}
            />
          );
        }
        return elems;
      })}

      {/* Interactive overlay for drawing / tapping */}
      <div
        className={`page-overlay-layer ${isInkMode ? 'drawing' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {/* Live stroke preview */}
        {liveStroke.length > 1 && (
          <svg width={pxW} height={pxH} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <polyline
              fill="none"
              stroke={mode === 'eraser' ? '#ef4444' : '#0265dc'}
              strokeWidth={mode === 'eraser' ? 12 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={mode === 'eraser' ? 0.35 : 0.9}
              points={liveStroke.map(([x, y]) => `${x * scale},${viewYFromPdfY(y)}`).join(' ')}
            />
          </svg>
        )}

        {/* Sticky note & voice markers */}
        {comments
          .filter((c) => c.subtype === 'Text' || c.subtype === 'Sound')
          .map((c) => (
            <button
              key={`${c.page}-${c.index}`}
              title={c.contents || c.kind}
              onClick={(e) => {
                e.stopPropagation();
                onSelectComment(c);
              }}
              style={{
                position: 'absolute',
                left: (c.rect[0] ?? 10) * scale,
                top: (c.rect[1] ?? 10) * scale,
                width: 24,
                height: 24,
                borderRadius: 6,
                background: c.subtype === 'Sound' ? '#0ea5e9' : '#f59e0b',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(0,0,0,0.25)'
              }}
            >
              {c.subtype === 'Sound' ? <Mic size={13} /> : <MessageSquare size={13} />}
            </button>
          ))}

        {/* Interactive form fields */}
        {mode === 'view' &&
          widgets.map((w, wi) => (
            <button
              key={`${w.field}-${wi}`}
              title={w.field}
              onClick={(e) => {
                e.stopPropagation();
                onFillWidget(w);
              }}
              style={{
                position: 'absolute',
                left: w.rect[0] * scale,
                top: w.rect[1] * scale,
                width: Math.max(8, (w.rect[2] - w.rect[0]) * scale),
                height: Math.max(8, (w.rect[3] - w.rect[1]) * scale),
                background: 'rgba(20, 122, 243, 0.14)',
                border: '1px solid rgba(20, 122, 243, 0.45)',
                borderRadius: 2
              }}
            />
          ))}
      </div>
    </div>
  );
}

export function ViewerView({
  doc,
  fileKey,
  prefs,
  bookmarks,
  digitalIds,
  onRefreshDoc,
  onUpdatePrefs,
  onRefreshBookmarks,
  onSave,
  onClose,
  onOpenTool,
  onToast,
  initialMode = 'view'
}: ViewerViewProps) {
  const [scale, setScale] = useState(1.2);
  const [currentPage, setCurrentPage] = useState(0);
  const [mode, setMode] = useState<ActiveMode>(initialMode);
  const [readingMode, setReadingMode] = useState(false);
  const [readingBlocks, setReadingBlocks] = useState<ReadingBlock[]>([]);
  const [comments, setComments] = useState<CommentInfo[]>([]);
  const [widgets, setWidgets] = useState<WidgetInfo[]>([]);
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [attachments, setAttachments] = useState<AttachmentInfo[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [sheet, setSheet] = useState<
    null | 'outline' | 'comments' | 'comment_detail' | 'attachments' | 'more' | 'toolbar' | 'properties' | 'signature' | 'digital_sign' | 'read_aloud' | 'voice'
  >(null);
  const [selectedComment, setSelectedComment] = useState<CommentInfo | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [typedSig, setTypedSig] = useState('');
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigStrokesRef = useRef<Point2D[][]>([]);
  const sigDrawingRef = useRef(false);
  const [pendingVoicePos, setPendingVoicePos] = useState<{ page: number; x: number; y: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<VoiceCommentRecorder | null>(null);
  const [signReason, setSignReason] = useState('Approved');
  const [signPassword, setSignPassword] = useState('');
  const [selectedId, setSelectedId] = useState<string>(digitalIds[0]?.id ?? '');

  // Read Aloud state
  const [raPlaying, setRaPlaying] = useState(false);
  const [raBlock, setRaBlock] = useState(0);
  const [raRate, setRaRate] = useState(1.0);
  const [raVoice, setRaVoice] = useState('');
  const raCtrlRef = useRef<ReadAloudController | null>(null);

  useEffect(() => {
    raCtrlRef.current = new ReadAloudController({
      onState: (playing, blockIdx) => {
        setRaPlaying(playing);
        setRaBlock(blockIdx);
      },
      onEnd: () => {
        setRaPlaying(false);
        onToast('Finished reading page.');
      }
    });
    return () => raCtrlRef.current?.stop();
  }, [onToast]);

  const reloadMeta = useCallback(async () => {
    try {
      const [cm, wg, ol, at] = await Promise.all([
        engine.comments(doc.id),
        engine.widgets(doc.id),
        engine.outline(doc.id),
        engine.attachments(doc.id)
      ]);
      setComments(cm);
      setWidgets(wg);
      setOutline(ol);
      setAttachments(at);
    } catch {
      // ignore if worker busy
    }
  }, [doc.id]);

  useEffect(() => {
    void reloadMeta();
  }, [doc.generation, reloadMeta]);

  useEffect(() => {
    if (!readingMode) return;
    engine.readingBlocks(doc.id, currentPage).then(setReadingBlocks).catch(() => setReadingBlocks([]));
  }, [doc.id, currentPage, doc.generation, readingMode]);

  const runSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    const all: SearchHit[] = [];
    for (let p = 0; p < doc.pages.length; p++) {
      const hits = await engine.findInPage(doc.id, p, searchQuery, false, false);
      all.push(...hits);
    }
    setSearchHits(all);
    if (all.length === 0) onToast('No matches found');
    else setCurrentPage(all[0].range.page);
  };

  const applyAction = async (action: Record<string, unknown>, msg?: string) => {
    await engine.applyAction(doc.id, action);
    await onRefreshDoc();
    if (msg) onToast(msg);
  };

  const startReadAloud = async () => {
    const blocks = await engine.readingBlocks(doc.id, currentPage);
    if (blocks.length === 0) {
      onToast('No readable text on this page. Try Recognize text (OCR).');
      return;
    }
    setReadingBlocks(blocks);
    raCtrlRef.current?.setRate(raRate);
    raCtrlRef.current?.setVoice(raVoice);
    raCtrlRef.current?.start(doc.name, blocks, 0);
  };

  const toggleVoiceRecording = async () => {
    if (!recording) {
      const rec = new VoiceCommentRecorder();
      recorderRef.current = rec;
      try {
        await rec.start();
        setRecording(true);
      } catch {
        onToast('Microphone access denied.');
      }
    } else if (recorderRef.current && pendingVoicePos) {
      const pcm = await recorderRef.current.stop();
      setRecording(false);
      await applyAction(
        {
          kind: 'comment_add_sound',
          page: pendingVoicePos.page,
          x: pendingVoicePos.x,
          y: pendingVoicePos.y,
          rate: pcm.rate,
          channels: pcm.channels,
          samples_b64: uint8ToBase64(pcm.pcmBigEndian),
          contents: `Voice comment (${pcm.durationSec.toFixed(1)}s)`,
          author: prefs.authorName || 'Leafbind User'
        },
        'Voice comment added'
      );
      setSheet(null);
    }
  };

  const doPrint = async () => {
    try {
      const bytes = await engine.saveBytes(doc.id);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const frame = document.createElement('iframe');
      frame.style.display = 'none';
      frame.src = url;
      document.body.appendChild(frame);
      frame.onload = () => {
        frame.contentWindow?.print();
        setTimeout(() => {
          frame.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      };
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Print failed');
    }
  };

  const doShare = async () => {
    try {
      const bytes = await engine.saveBytes(doc.id);
      const file = new File([new Uint8Array(bytes)], doc.name, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: doc.name });
      } else {
        downloadBytes(doc.name, bytes, 'application/pdf');
        onToast('Downloaded a copy for sharing');
      }
    } catch {
      // user canceled share sheet
    }
  };

  const handleQuickTool = (id: QuickToolId) => {
    switch (id) {
      case 'edit':
        setMode(mode === 'edit_freetext' ? 'view' : 'edit_freetext');
        break;
      case 'comment':
        setSheet('comments');
        break;
      case 'note':
        setMode(mode === 'note' ? 'view' : 'note');
        break;
      case 'voice':
        setMode(mode === 'voice' ? 'view' : 'voice');
        break;
      case 'highlight':
        onToast('Use Search or select text to highlight; tap Note/Draw for instant markup.');
        setMode(mode === 'highlight' ? 'view' : 'highlight');
        break;
      case 'draw':
        setMode(mode === 'draw' ? 'view' : 'draw');
        break;
      case 'eraser':
        setMode(mode === 'eraser' ? 'view' : 'eraser');
        break;
      case 'fill_sign':
        setSheet('signature');
        break;
      case 'export':
        onOpenTool('export');
        break;
      case 'read_aloud':
        void startReadAloud();
        break;
      case 'stamp':
        setMode('fill_check');
        break;
      case 'more':
        setSheet('more');
        break;
    }
  };

  const toolLabel: Record<QuickToolId, { label: string; icon: typeof PenTool }> = {
    edit: { label: 'Edit PDF', icon: FilePenLine },
    comment: { label: 'Comment', icon: MessageSquare },
    highlight: { label: 'Highlight', icon: Highlighter },
    draw: { label: 'Draw', icon: PenLine },
    eraser: { label: 'Eraser', icon: Eraser },
    fill_sign: { label: 'Fill & Sign', icon: PenTool },
    export: { label: 'Export PDF', icon: FileDown },
    more: { label: 'More tools', icon: LayoutGrid },
    read_aloud: { label: 'Read aloud', icon: Volume2 },
    voice: { label: 'Voice', icon: Mic },
    note: { label: 'Note', icon: MessageSquare },
    stamp: { label: 'Checkmark', icon: Check }
  };

  const visiblePages =
    prefs.pageMode === 'single'
      ? prefs.spread === 'two' || prefs.spread === 'twocover'
        ? prefs.spread === 'twocover' && currentPage === 0
          ? [0]
          : [currentPage, currentPage + 1].filter((p) => p < doc.pages.length)
        : [currentPage]
      : doc.pages.map((_, i) => i);

  const renderPageFrame = (pageIdx: number) => {
    const info = doc.pages[pageIdx];
    if (!info) return null;
    return (
      <PageCanvas
        key={`${pageIdx}-${doc.generation}`}
        docId={doc.id}
        generation={doc.generation}
        pageIndex={pageIdx}
        widthPt={info.width}
        heightPt={info.height}
        scale={scale}
        nightMode={prefs.nightMode}
        mode={mode}
        shapeSnap={prefs.shapeSnap}
        stylusScrollsWithFinger={prefs.stylusScrollsWithFinger}
        comments={comments.filter((c) => c.page === pageIdx)}
        widgets={widgets.filter((w) => w.page === pageIdx)}
        searchHits={searchHits.filter((h) => h.range.page === pageIdx)}
        onAddNote={async (p, x, y) => {
          const text = window.prompt('Sticky note text:');
          if (!text) return;
          await applyAction({ kind: 'comment_add_note', page: p, x, y, contents: text, author: prefs.authorName || 'Leafbind User' }, 'Note added');
          setMode('view');
        }}
        onAddVoice={(p, x, y) => {
          setPendingVoicePos({ page: p, x, y });
          setSheet('voice');
        }}
        onAddInk={async (p, strokes) => {
          await applyAction({ kind: 'comment_add_ink', page: p, strokes, color: [0.01, 0.4, 0.86], width: 2.5, author: prefs.authorName || 'Leafbind User' });
        }}
        onEraseInk={async (p, path) => {
          const ink = comments.find((c) => c.page === p && c.subtype === 'Ink');
          if (!ink) {
            onToast('No drawing on this page to erase.');
            return;
          }
          await applyAction({ kind: 'comment_erase_ink', page: p, index: ink.index, path, radius: 14 });
        }}
        onAddFreeText={async (p, x, y) => {
          const text = window.prompt('Text to place on page:');
          if (!text) return;
          await applyAction(
            { kind: 'comment_add_freetext', page: p, rect: [x, y - 28, x + 220, y], contents: text, font_size: 13, color: [0.08, 0.13, 0.23] },
            'Text box added'
          );
          setMode('view');
        }}
        onAddFillMark={async (p, x, y, mark) => {
          await applyAction({ kind: 'fill_sign_mark', page: p, rect: [x - 8, y - 8, x + 8, y + 8], mark, color: [0, 0, 0] });
        }}
        onAddFillText={async (p, x, y) => {
          const text = window.prompt('Type text:');
          if (!text) return;
          await applyAction({ kind: 'fill_sign_text', page: p, rect: [x, y - 20, x + 180, y], contents: text, font_size: 12, color: [0, 0, 0] });
          setMode('view');
        }}
        onPlaceSignature={async (p, x, y) => {
          const strokes = sigStrokesRef.current;
          if (strokes.length === 0) {
            setSheet('signature');
            return;
          }
          const translated = strokes.map((st) => st.map(([sx, sy]): Point2D => [x + sx * 0.45, y - sy * 0.45]));
          await applyAction({ kind: 'fill_sign_signature', page: p, strokes: translated, color: [0.06, 0.09, 0.16], width: 2.0 }, 'Signature placed');
          setMode('view');
        }}
        onSelectComment={(c) => {
          setSelectedComment(c);
          setSheet('comment_detail');
        }}
        onFillWidget={async (w) => {
          if (w.kind === 'checkbox') {
            await applyAction({ kind: 'form_fill', name: w.field, field_kind: 'checkbox', checked: !w.on });
          } else if (w.kind === 'signature') {
            setSheet('digital_sign');
          } else {
            const val = window.prompt(`Value for ${w.field}:`, w.value ?? '');
            if (val === null) return;
            await applyAction({ kind: 'form_fill', name: w.field, field_kind: 'text', value: val });
          }
        }}
      />
    );
  };

  return (
    <div className="viewer-root">
      <header className="top-bar bordered">
        <button className="icon-btn" aria-label="Back" onClick={onClose}>
          <ArrowLeft size={20} />
        </button>
        <button
          className={`icon-btn ${raPlaying ? 'active' : ''}`}
          title="Read aloud"
          onClick={() => (raPlaying ? raCtrlRef.current?.pause() : void startReadAloud())}
        >
          <Volume2 size={20} />
        </button>
        <div className="spacer" style={{ textAlign: 'center', fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 6px' }}>
          {doc.name}
          {doc.dirty && <span style={{ color: 'var(--accent)', marginLeft: 4 }}>•</span>}
        </div>
        <button className="icon-btn" title="Undo" disabled={!doc.undo} onClick={() => void engine.undo(doc.id).then(onRefreshDoc)}>
          <Undo2 size={18} />
        </button>
        <button className="icon-btn" title="Redo" disabled={!doc.redo} onClick={() => void engine.redo(doc.id).then(onRefreshDoc)}>
          <Redo2 size={18} />
        </button>
        <button className="icon-btn" title="Find" onClick={() => setSearchOpen((s) => !s)}>
          <Search size={18} />
        </button>
        <button className="icon-btn" title="Save" onClick={() => void onSave(false)}>
          <Save size={18} />
        </button>
        <button className="icon-btn" title="Share" onClick={() => void doShare()}>
          <Share2 size={18} />
        </button>
        <button className="icon-btn" title="More" onClick={() => setSheet('more')}>
          <MoreVertical size={18} />
        </button>
      </header>

      {searchOpen && (
        <div className="top-bar bordered" style={{ height: 48, gap: 8 }}>
          <input
            className="field"
            style={{ padding: '6px 10px' }}
            placeholder="Find in document…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
          />
          <button className="btn primary" onClick={() => void runSearch()}>Find</button>
          {prefs.showSearchCount && searchHits.length > 0 && <span className="pill">{searchHits.length} hits</span>}
          <button className="icon-btn" onClick={() => { setSearchOpen(false); setSearchHits([]); }}>✕</button>
        </div>
      )}

      {mode !== 'view' && (
        <div className="top-bar bordered" style={{ height: 42, justifyContent: 'space-between', fontSize: 13 }}>
          <span>
            Mode: <strong>{mode.replace('_', ' ')}</strong>
            {mode === 'draw' && prefs.stylusScrollsWithFinger ? ' (stylus draws, fingers scroll)' : ''}
          </span>
          <button className="btn" style={{ padding: '4px 12px', fontSize: 12 }} onClick={() => setMode('view')}>Done</button>
        </div>
      )}

      {/* Main viewport */}
      <div
        className="viewer-canvas-wrap"
        style={readingMode ? { background: 'var(--surface)' } : undefined}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setScale((s) => Math.max(0.4, Math.min(4.0, s + (e.deltaY < 0 ? 0.15 : -0.15))));
          }
        }}
      >
        {readingMode ? (
          <div style={{ maxWidth: 680, width: '100%', padding: '16px 20px', fontSize: 18, lineHeight: 1.65 }}>
            {readingBlocks.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>No reflowable text on page {currentPage + 1}.</p>
            ) : (
              readingBlocks.map((b, i) => (
                <p
                  key={i}
                  style={{
                    background: raPlaying && raBlock === i ? 'rgba(250, 204, 21, 0.35)' : 'transparent',
                    padding: '4px 6px',
                    borderRadius: 6
                  }}
                >
                  {b.text}
                </p>
              ))
            )}
          </div>
        ) : prefs.pageMode === 'single' && prefs.spread !== 'none' ? (
          <div className="viewer-pages-spread">{visiblePages.map(renderPageFrame)}</div>
        ) : (
          visiblePages.map(renderPageFrame)
        )}
      </div>

      {/* Status & page controls */}
      {prefs.showStatusBarInDocs && (
        <div className="top-bar bordered" style={{ height: 40, justifyContent: 'center', gap: 10, fontSize: 12 }}>
          <button className="icon-btn" style={{ width: 32, height: 32 }} disabled={currentPage <= 0} onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}>‹</button>
          <span>Page {currentPage + 1} of {doc.pages.length}</span>
          <button className="icon-btn" style={{ width: 32, height: 32 }} disabled={currentPage >= doc.pages.length - 1} onClick={() => setCurrentPage((p) => Math.min(doc.pages.length - 1, p + 1))}>›</button>
          <span style={{ opacity: 0.4 }}>|</span>
          <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setScale((s) => Math.max(0.4, s - 0.2))}><ZoomOut size={16} /></button>
          <span>{Math.round(scale * 100)}%</span>
          <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setScale((s) => Math.min(4.0, s + 0.2))}><ZoomIn size={16} /></button>
        </div>
      )}

      {/* Read Aloud mini player */}
      {raPlaying && (
        <div className="read-aloud-bar">
          <button className="icon-btn" onClick={() => raCtrlRef.current?.skip(-1)}><SkipBack size={18} /></button>
          <button className="icon-btn active" onClick={() => raCtrlRef.current?.pause()}><Pause size={18} /></button>
          <button className="icon-btn" onClick={() => raCtrlRef.current?.skip(1)}><SkipForward size={18} /></button>
          <button className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setSheet('read_aloud')}>
            {raRate.toFixed(1)}x • Player
          </button>
          <div className="spacer" />
          <button className="icon-btn" onClick={() => raCtrlRef.current?.stop()}><Square size={16} /></button>
        </div>
      )}

      {/* Customizable Quick Toolbar */}
      <nav className="quick-toolbar">
        {prefs.quickToolbar.map((id) => {
          const item = toolLabel[id];
          const Icon = item.icon;
          const active =
            (id === 'draw' && mode === 'draw') ||
            (id === 'eraser' && mode === 'eraser') ||
            (id === 'edit' && mode === 'edit_freetext') ||
            (id === 'note' && mode === 'note') ||
            (id === 'voice' && mode === 'voice');
          return (
            <button key={id} className={`qt-btn ${active ? 'active' : ''}`} onClick={() => handleQuickTool(id)}>
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* More tools sheet */}
      {sheet === 'more' && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Tools & View</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <button className="sheet-row" onClick={() => { setReadingMode((r) => !r); setSheet(null); }}><BookOpen size={18} /> {readingMode ? 'Exit Reading Mode' : 'Reading Mode (reflow)'}</button>
            <button className="sheet-row" onClick={() => { onUpdatePrefs({ nightMode: !prefs.nightMode }); setSheet(null); }}><Moon size={18} /> {prefs.nightMode ? 'Disable Night Mode' : 'Enable Night Mode'}</button>
            <button className="sheet-row" onClick={() => { onUpdatePrefs({ pageMode: prefs.pageMode === 'continuous' ? 'single' : 'continuous' }); setSheet(null); }}><LayoutGrid size={18} /> Page mode: {prefs.pageMode}</button>
            <button className="sheet-row" onClick={() => { onUpdatePrefs({ pageMode: 'single', spread: prefs.spread === 'two' ? 'twocover' : prefs.spread === 'twocover' ? 'none' : 'two' }); setSheet(null); }}><BookOpen size={18} /> Two-page spread: {prefs.spread}</button>
            <button className="sheet-row" onClick={() => setSheet('outline')}><Bookmark size={18} /> Outline & Bookmarks ({outline.length + bookmarks.length})</button>
            <button className="sheet-row" onClick={() => setSheet('attachments')}><Paperclip size={18} /> Attachments ({attachments.length})</button>
            <button className="sheet-row" onClick={() => { setMode('note'); setSheet(null); }}><MessageSquare size={18} /> Add sticky note</button>
            <button className="sheet-row" onClick={() => { setMode('voice'); setSheet(null); }}><Mic size={18} /> Add voice comment</button>
            <button className="sheet-row" onClick={() => { setMode('eraser'); setSheet(null); }}><Eraser size={18} /> Eraser (for drawings)</button>
            <button className="sheet-row" onClick={() => setSheet('digital_sign')}><PenTool size={18} /> Sign with Digital ID (.p12 / .pfx)</button>
            <button className="sheet-row" onClick={() => { setSheet(null); onOpenTool('organize'); }}><LayoutGrid size={18} /> Organize pages</button>
            <button className="sheet-row" onClick={() => { setSheet(null); onOpenTool('crop'); }}><LayoutGrid size={18} /> Crop pages</button>
            <button className="sheet-row" onClick={() => { setSheet(null); onOpenTool('compress'); }}><FileDown size={18} /> Compress PDF</button>
            <button className="sheet-row" onClick={() => { setSheet(null); onOpenTool('ocr'); }}><Search size={18} /> Recognize text (OCR)</button>
            <button className="sheet-row" onClick={() => { setSheet(null); onOpenTool('password'); }}><FilePenLine size={18} /> Set / remove password</button>
            <button className="sheet-row" onClick={() => { setSheet(null); void onSave(true); }}><Save size={18} /> Save a copy</button>
            <button className="sheet-row" onClick={() => { setSheet(null); void doPrint(); }}><Printer size={18} /> Print</button>
            <button className="sheet-row" onClick={() => setSheet('toolbar')}><LayoutGrid size={18} /> Customize quick toolbar</button>
            {prefs.enableDocumentProperties && (
              <button className="sheet-row" onClick={() => setSheet('properties')}><BookOpen size={18} /> Document properties</button>
            )}
          </div>
        </div>
      )}

      {/* Outline & User Bookmarks */}
      {sheet === 'outline' && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Outline & Bookmarks</h3>
              <button
                className="btn primary"
                onClick={async () => {
                  await addBookmark({
                    id: crypto.randomUUID(),
                    fileKey,
                    page: currentPage,
                    label: `Page ${currentPage + 1}`,
                    createdAt: Date.now()
                  });
                  await onRefreshBookmarks();
                  onToast(`Bookmarked page ${currentPage + 1}`);
                }}
              >
                + Bookmark p.{currentPage + 1}
              </button>
            </div>
            {bookmarks.length > 0 && (
              <>
                <div className="pill" style={{ marginBottom: 8 }}>Your bookmarks</div>
                {bookmarks.map((bm) => (
                  <div key={bm.id} className="sheet-row">
                    <button style={{ flex: 1, textAlign: 'start' }} onClick={() => { setCurrentPage(bm.page); setSheet(null); }}>
                      {bm.label}
                    </button>
                    <button className="icon-btn" onClick={() => void deleteBookmark(bm.id).then(onRefreshBookmarks)}>✕</button>
                  </div>
                ))}
              </>
            )}
            <div className="pill" style={{ margin: '10px 0 8px' }}>Document outline</div>
            {outline.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>This PDF has no table of contents.</p>
            ) : (
              outline.map((item, i) => (
                <button
                  key={i}
                  className="sheet-row"
                  style={{ paddingLeft: 8 + item.level * 16 }}
                  onClick={() => {
                    if (item.page !== null) setCurrentPage(item.page);
                    setSheet(null);
                  }}
                >
                  <span style={{ flex: 1 }}>{item.title}</span>
                  {item.page !== null && <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>p.{item.page + 1}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Comments List */}
      {sheet === 'comments' && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>{comments.length} Comments</h3>
              <button className="btn" onClick={() => { setMode('note'); setSheet(null); }}>+ Note</button>
            </div>
            {comments.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>No comments yet. Add a note, voice comment, or drawing.</p>
            ) : (
              comments.map((c) => (
                <button
                  key={`${c.page}-${c.index}`}
                  className="sheet-row"
                  onClick={() => {
                    setSelectedComment(c);
                    setCurrentPage(c.page);
                    setSheet('comment_detail');
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{c.author || c.kind} • p.{c.page + 1}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{c.contents || c.subtype}</div>
                  </div>
                  {c.state && <span className="pill">{c.state}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Comment Detail + Reply + Voice Play */}
      {sheet === 'comment_detail' && selectedComment && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>{selectedComment.author || selectedComment.kind}</h3>
              <button className="icon-btn" onClick={() => setSheet(null)}>✕</button>
            </div>
            <p style={{ fontSize: 14 }}>{selectedComment.contents || '(no text)'}</p>
            {selectedComment.subtype === 'Sound' && (
              <button
                className="btn primary"
                style={{ marginBottom: 12 }}
                onClick={async () => {
                  const wav = await engine.soundWavBytes(doc.id, selectedComment.page, selectedComment.index);
                  playWavBytes(wav);
                }}
              >
                <Play size={16} /> Play voice comment
              </button>
            )}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input className="field" placeholder="Write a reply…" value={replyText} onChange={(e) => setReplyText(e.target.value)} />
              <button
                className="btn primary"
                onClick={async () => {
                  if (!replyText.trim()) return;
                  await applyAction(
                    { kind: 'comment_reply', page: selectedComment.page, index: selectedComment.index, text: replyText, author: prefs.authorName || 'Leafbind User' },
                    'Reply added'
                  );
                  setReplyText('');
                  setSheet('comments');
                }}
              >
                Reply
              </button>
            </div>
            <div className="chip-row">
              {['Accepted', 'Completed', 'Rejected'].map((st) => (
                <button
                  key={st}
                  className="chip"
                  onClick={() => void applyAction({ kind: 'comment_set_status', page: selectedComment.page, index: selectedComment.index, state: st, author: prefs.authorName || 'Leafbind User' }, `Marked ${st}`)}
                >
                  {st}
                </button>
              ))}
              <button
                className="btn danger"
                onClick={async () => {
                  await applyAction({ kind: 'comment_delete', page: selectedComment.page, index: selectedComment.index }, 'Comment deleted');
                  setSheet(null);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attachments */}
      {sheet === 'attachments' && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Attachments ({attachments.length})</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            {attachments.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>No embedded files.</p>
            ) : (
              attachments.map((att, i) => (
                <button
                  key={i}
                  className="sheet-row"
                  onClick={async () => {
                    const bytes = await engine.attachmentBytes(doc.id, i);
                    downloadBytes(att.name, bytes, 'application/octet-stream');
                  }}
                >
                  <Paperclip size={18} />
                  <span style={{ flex: 1 }}>{att.name}</span>
                  {att.size !== null && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{formatBytes(att.size)}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Voice Comment Recorder */}
      {sheet === 'voice' && (
        <div className="backdrop center" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Voice Comment</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Records signed 16-bit big-endian PCM (PDF §13.3) so your recording plays identically on Leafbind Android and Acrobat.
            </p>
            <button className={`btn ${recording ? 'danger' : 'primary'}`} onClick={() => void toggleVoiceRecording()}>
              <Mic size={16} /> {recording ? 'Stop & attach' : 'Start recording'}
            </button>
          </div>
        </div>
      )}

      {/* Fill & Sign / Signature Pad */}
      {sheet === 'signature' && (
        <div className="backdrop center" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Fill & Sign</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <div className="chip-row" style={{ marginBottom: 12 }}>
              <button className="chip" onClick={() => { setMode('fill_text'); setSheet(null); }}>Type text</button>
              <button className="chip" onClick={() => { setMode('fill_check'); setSheet(null); }}>✓ Checkmark</button>
              <button className="chip" onClick={() => { setMode('fill_cross'); setSheet(null); }}>✕ Cross</button>
              <button className="chip" onClick={() => setSheet('digital_sign')}>Digital ID (.p12)</button>
            </div>
            <div className="chip-row" style={{ marginBottom: 8 }}>
              <button className={`chip ${sigMode === 'draw' ? 'active' : ''}`} onClick={() => setSigMode('draw')}>Draw signature</button>
              <button className={`chip ${sigMode === 'type' ? 'active' : ''}`} onClick={() => setSigMode('type')}>Type signature</button>
            </div>
            {sigMode === 'draw' ? (
              <canvas
                ref={sigCanvasRef}
                width={480}
                height={160}
                style={{ width: '100%', height: 150, background: '#fff', border: '1px solid var(--divider)', borderRadius: 10, touchAction: 'none' }}
                onPointerDown={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const p: Point2D = [e.clientX - r.left, e.clientY - r.top];
                  sigDrawingRef.current = true;
                  sigStrokesRef.current.push([p]);
                }}
                onPointerMove={(e) => {
                  if (!sigDrawingRef.current) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const p: Point2D = [e.clientX - r.left, e.clientY - r.top];
                  const cur = sigStrokesRef.current[sigStrokesRef.current.length - 1];
                  const prev = cur[cur.length - 1];
                  cur.push(p);
                  const ctx = e.currentTarget.getContext('2d');
                  if (ctx && prev) {
                    ctx.strokeStyle = '#0f172a';
                    ctx.lineWidth = 2.5;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo((prev[0] / r.width) * 480, (prev[1] / r.height) * 160);
                    ctx.lineTo((p[0] / r.width) * 480, (p[1] / r.height) * 160);
                    ctx.stroke();
                  }
                }}
                onPointerUp={() => { sigDrawingRef.current = false; }}
              />
            ) : (
              <input
                className="field"
                style={{ fontFamily: '"Dancing Script", cursive', fontSize: 32, textAlign: 'center', padding: 18 }}
                placeholder="Your signature"
                value={typedSig}
                onChange={(e) => setTypedSig(e.target.value)}
              />
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
              <button
                className="btn"
                onClick={() => {
                  sigStrokesRef.current = [];
                  const ctx = sigCanvasRef.current?.getContext('2d');
                  if (ctx) ctx.clearRect(0, 0, 480, 160);
                }}
              >
                Clear
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  if (sigMode === 'type' && typedSig.trim()) {
                    onUpdatePrefs({ authorName: typedSig.trim() });
                    setMode('fill_text');
                  } else {
                    setMode('signature');
                    onToast('Tap anywhere on the page to place your signature.');
                  }
                  setSheet(null);
                }}
              >
                Use signature
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Digital Sign Dialog */}
      {sheet === 'digital_sign' && (
        <div className="backdrop center" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Sign with Digital ID (.p12 / .pfx)</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            {digitalIds.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                No digital IDs imported yet. Open Settings → Digital IDs to import a `.p12` / `.pfx` certificate (stored locally in IndexedDB; passwords are never saved).
              </p>
            ) : (
              <>
                <select className="field" value={selectedId} onChange={(e) => setSelectedId(e.target.value)} style={{ marginBottom: 10 }}>
                  {digitalIds.map((id) => (
                    <option key={id.id} value={id.id}>{id.info.name} ({id.info.algorithm})</option>
                  ))}
                </select>
                <input className="field" type="password" placeholder="Digital ID password" value={signPassword} onChange={(e) => setSignPassword(e.target.value)} style={{ marginBottom: 10 }} />
                <input className="field" placeholder="Reason (optional)" value={signReason} onChange={(e) => setSignReason(e.target.value)} style={{ marginBottom: 12 }} />
                <button
                  className="btn primary"
                  onClick={async () => {
                    const idObj = digitalIds.find((x) => x.id === selectedId);
                    if (!idObj) return;
                    if (idObj.info.requires_external_signer) {
                      onToast('RSA browser signing bridge via Web Crypto is queued for the final release merge; P-256 IDs sign directly today.');
                      return;
                    }
                    try {
                      const signed = await engine.signWithPkcs12(doc.id, new Uint8Array(idObj.p12Bytes), signPassword, {
                        page: currentPage,
                        rect: [72, 72, 260, 128],
                        reason: signReason
                      });
                      downloadBytes(doc.name.replace(/\.pdf$/i, '-signed.pdf'), signed, 'application/pdf');
                      onToast('Document signed and downloaded');
                      setSheet(null);
                    } catch (e) {
                      onToast(e instanceof Error ? e.message : 'Signing failed');
                    }
                  }}
                >
                  Sign PDF
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Read Aloud Full Player */}
      {sheet === 'read_aloud' && (
        <div className="backdrop center" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Read Aloud Player</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <label style={{ fontSize: 13 }}>Voice</label>
            <select
              className="field"
              value={raVoice}
              onChange={(e) => {
                setRaVoice(e.target.value);
                raCtrlRef.current?.setVoice(e.target.value);
              }}
              style={{ marginBottom: 12 }}
            >
              <option value="">System default</option>
              {(raCtrlRef.current?.voices() ?? []).map((v) => (
                <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
              ))}
            </select>
            <label style={{ fontSize: 13 }}>Speed: {raRate.toFixed(1)}x</label>
            <input
              type="range"
              min="0.6"
              max="2.0"
              step="0.1"
              value={raRate}
              onChange={(e) => {
                const n = Number(e.target.value);
                setRaRate(n);
                raCtrlRef.current?.setRate(n);
              }}
              style={{ width: '100%' }}
            />
          </div>
        </div>
      )}

      {/* Customize Quick Toolbar */}
      {sheet === 'toolbar' && (
        <div className="backdrop" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Customize Quick Toolbar</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <div className="chip-row">
              {(Object.keys(toolLabel) as QuickToolId[]).map((id) => {
                const on = prefs.quickToolbar.includes(id);
                return (
                  <button
                    key={id}
                    className={`chip ${on ? 'active' : ''}`}
                    onClick={() => {
                      const next = on ? prefs.quickToolbar.filter((x) => x !== id) : [...prefs.quickToolbar, id];
                      if (next.length > 0) onUpdatePrefs({ quickToolbar: next });
                    }}
                  >
                    {toolLabel[id].label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Document Properties */}
      {sheet === 'properties' && (
        <div className="backdrop center" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header"><h3>Document Properties</h3><button className="icon-btn" onClick={() => setSheet(null)}>✕</button></div>
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '8px 12px', fontSize: 13 }}>
              <strong>File</strong><span>{doc.name}</span>
              <strong>Pages</strong><span>{doc.pages.length}</span>
              <strong>PDF Version</strong><span>{doc.pdf_version}</span>
              <strong>Size</strong><span>{formatBytes(doc.file_size)}</span>
              <strong>Title</strong><span>{doc.title || '—'}</span>
              <strong>Author</strong><span>{doc.author || '—'}</span>
              <strong>Created</strong><span>{doc.created || '—'}</span>
              <strong>Modified</strong><span>{doc.modified || '—'}</span>
              <strong>Encrypted</strong><span>{doc.encrypted ? 'Yes' : 'No'}</span>
              <strong>Signed</strong><span>{doc.signed ? 'Yes' : 'No'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
