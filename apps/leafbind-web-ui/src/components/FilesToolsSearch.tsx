import { useState } from 'react';
import {
  Combine,
  Crop,
  FileDown,
  FilePenLine,
  FilePlus2,
  FolderOpen,
  LayoutGrid,
  Lock,
  MessageSquareText,
  Minimize2,
  PenTool,
  ScanLine,
  ScanText,
  Search,
  Star,
  Volume2
} from 'lucide-react';
import type { AppPreferences, StoredFileEntry } from '../types/leafbind';
import { formatBytes, t } from '../i18n';

export function FilesView({
  prefs,
  files,
  onOpenFile,
  onBrowsePdf,
  onPickFolder,
  onToggleStar
}: {
  prefs: AppPreferences;
  files: StoredFileEntry[];
  onOpenFile: (entry: StoredFileEntry) => void;
  onBrowsePdf: () => void;
  onPickFolder: () => void;
  onToggleStar: (entry: StoredFileEntry) => void;
}) {
  return (
    <div className="scroll-body">
      <header className="top-bar">
        <span className="brand-title">{t(prefs.locale, 'home_tab_files', 'Files')}</span>
        <button className="btn" onClick={onPickFolder}>Add folder</button>
        <button className="btn primary" onClick={onBrowsePdf}>Open PDF</button>
      </header>
      <div className="file-list">
        {files.length === 0 ? (
          <div className="empty-state">
            <FolderOpen size={36} />
            <h3>Your browser library is empty</h3>
            <p>Files opened or created in Leafbind are cached privately in OPFS / IndexedDB on this device.</p>
          </div>
        ) : (
          files.map((f) => (
            <div key={f.key} className="file-row" onClick={() => onOpenFile(f)} role="button" tabIndex={0}>
              {f.thumbDataUrl ? <img src={f.thumbDataUrl} alt="" className="file-thumb" /> : <div className="file-thumb">PDF</div>}
              <div className="file-meta">
                <div className="file-name">{f.name}</div>
                <div className="file-sub">
                  {f.location} • {formatBytes(f.size)}
                </div>
              </div>
              <button className="icon-btn" onClick={(e) => { e.stopPropagation(); onToggleStar(f); }}>
                <Star size={18} fill={f.starred ? '#f59e0b' : 'none'} color={f.starred ? '#f59e0b' : 'currentColor'} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ToolsView({ prefs, onLaunchTool }: { prefs: AppPreferences; onLaunchTool: (tool: string) => void }) {
  const [cat, setCat] = useState<'All' | 'Read' | 'Create' | 'Edit' | 'Convert'>('All');
  const loc = prefs.locale;
  const tools = [
    { id: 'fill_sign', cat: ['Edit'], icon: PenTool, title: t(loc, 'common_tool_fill_sign', 'Fill & Sign'), desc: 'Fill forms, place marks, draw or type signatures', color: '#7c3aed' },
    { id: 'comment', cat: ['Edit', 'Read'], icon: MessageSquareText, title: 'Add comment', desc: 'Notes, voice comments, highlights, shapes & drawing', color: '#b45309' },
    { id: 'read_aloud', cat: ['Read'], icon: Volume2, title: t(loc, 'common_tool_read_aloud', 'Read aloud'), desc: 'Listen with device speech and live word tracking', color: '#1d4ed8' },
    { id: 'create', cat: ['Create'], icon: FilePlus2, title: t(loc, 'common_tool_create', 'Create PDF'), desc: 'From blank page, images, text, or Office docs', color: '#be123c' },
    { id: 'scan', cat: ['Create'], icon: ScanLine, title: 'New scan', desc: 'Capture from camera with edge crop & filter preview', color: '#0e7490' },
    { id: 'combine', cat: ['Create', 'Edit'], icon: Combine, title: t(loc, 'common_tool_combine', 'Combine files'), desc: 'Merge several PDFs into one file locally', color: '#4f46e5' },
    { id: 'organize', cat: ['Edit'], icon: LayoutGrid, title: t(loc, 'common_tool_organize', 'Organize pages'), desc: 'Reorder, rotate, duplicate, extract & delete pages', color: '#4d7c0f' },
    { id: 'crop', cat: ['Edit'], icon: Crop, title: 'Crop pages', desc: 'Trim margins or reset crop boxes', color: '#0369a1' },
    { id: 'edit', cat: ['Edit'], icon: FilePenLine, title: t(loc, 'common_tool_edit', 'Edit PDF'), desc: 'Add text and images, edit pages, flatten', color: '#be185d' },
    { id: 'compress', cat: ['Convert'], icon: Minimize2, title: 'Compress PDF', desc: 'Shrink PDF file size offline', color: '#0f766e' },
    { id: 'export', cat: ['Convert'], icon: FileDown, title: 'Export PDF', desc: '15 formats: Word, RTF, Excel, PowerPoint, HTML, Markdown, TXT, JPEG, PNG, TIFF, CSV, TSV, XML, XFDF & FDF', color: '#c2410c' },
    { id: 'ocr', cat: ['Convert', 'Read'], icon: ScanText, title: 'Recognize text (OCR)', desc: 'Make scanned pages searchable using cached models', color: '#15803d' },
    { id: 'password', cat: ['Edit'], icon: Lock, title: 'Set password', desc: 'Protect or remove AES-256 PDF security', color: '#4338ca' }
  ];

  const shown = cat === 'All' ? tools : tools.filter((x) => x.cat.includes(cat));
  return (
    <div className="scroll-body">
      <header className="top-bar">
        <span className="brand-title">{t(loc, 'home_tab_tools', 'Tools')}</span>
      </header>
      <div className="chip-row" style={{ padding: '4px 16px 8px' }}>
        {(['All', 'Read', 'Create', 'Edit', 'Convert'] as const).map((c) => (
          <button key={c} className={`chip ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="tools-grid">
        {shown.map((tool) => {
          const Icon = tool.icon;
          return (
            <button key={tool.id} className="hub-card" onClick={() => onLaunchTool(tool.id)}>
              <div className="tool-tile-box" style={{ background: `${tool.color}1c`, color: tool.color }}>
                <Icon size={24} />
              </div>
              <h4>{tool.title}</h4>
              <p>{tool.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SearchView({
  prefs,
  files,
  onOpenFile
}: {
  prefs: AppPreferences;
  files: StoredFileEntry[];
  onOpenFile: (entry: StoredFileEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = files.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="scroll-body">
      <header className="top-bar">
        <span className="brand-title">{t(prefs.locale, 'home_tab_search', 'Search')}</span>
      </header>
      <div style={{ padding: '8px 16px 12px' }}>
        <input
          className="field"
          placeholder="Search files in your local library…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {filtered.length === 0 ? (
        <div className="empty-state">
          <Search size={36} />
          <h3>No matching files</h3>
          <p>Open a document to search inside its pages with full text matching.</p>
        </div>
      ) : (
        <div className="file-list">
          {filtered.map((f) => (
            <button key={f.key} className="file-row" onClick={() => onOpenFile(f)}>
              {f.thumbDataUrl ? <img src={f.thumbDataUrl} alt="" className="file-thumb" /> : <div className="file-thumb">PDF</div>}
              <div className="file-meta">
                <div className="file-name">{f.name}</div>
                <div className="file-sub">{formatBytes(f.size)}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
