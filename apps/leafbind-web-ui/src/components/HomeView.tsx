import { useState } from 'react';
import {
  Clock,
  FolderOpen,
  LayoutGrid,
  List,
  PenTool,
  Plus,
  ScanLine,
  Smartphone,
  Star,
  Trash2,
  UserRound,
  Volume2,
  FilePlus2,
  FilePenLine,
  Combine
} from 'lucide-react';
import type { AppPreferences, StoredFileEntry } from '../types/leafbind';
import { formatBytes, t } from '../i18n';

interface HomeViewProps {
  prefs: AppPreferences;
  files: StoredFileEntry[];
  wasmReady: boolean;
  onOpenFile: (entry: StoredFileEntry) => void;
  onBrowsePdf: () => void;
  onPickFolder: () => void;
  onToggleStar: (entry: StoredFileEntry) => void;
  onDeleteFile: (entry: StoredFileEntry) => void;
  onClearRecent: () => void;
  onToggleGrid: () => void;
  onOpenSettings: () => void;
  onLaunchTool: (tool: string) => void;
}

export function HomeView({
  prefs,
  files,
  wasmReady,
  onOpenFile,
  onBrowsePdf,
  onPickFolder,
  onToggleStar,
  onDeleteFile,
  onClearRecent,
  onToggleGrid,
  onOpenSettings,
  onLaunchTool
}: HomeViewProps) {
  const [subTab, setSubTab] = useState<'recent' | 'starred' | 'device'>('recent');
  const [fabOpen, setFabOpen] = useState(false);

  const visible =
    subTab === 'starred'
      ? files.filter((f) => f.starred)
      : subTab === 'device'
        ? files.filter((f) => f.source === 'folder' || f.source === 'saved')
        : files;

  const loc = prefs.locale;
  const dark =
    !prefs.eInk &&
    (prefs.theme === 'dark' ||
      (prefs.theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches));

  const carousel = [
    { id: 'open', icon: FolderOpen, label: t(loc, 'home_open_file', 'Open file'), bg: dark ? '#1f2b44' : '#e8f1fe', fg: '#147af3', act: onBrowsePdf },
    { id: 'edit', icon: FilePenLine, label: t(loc, 'common_tool_edit', 'Edit PDF'), bg: dark ? '#3c1e31' : '#fcebf4', fg: '#d63384', act: () => onLaunchTool('edit') },
    { id: 'read', icon: Volume2, label: t(loc, 'common_tool_read_aloud', 'Read aloud'), bg: dark ? '#1d2d45' : '#eaf2fb', fg: '#2b6cb0', act: () => onLaunchTool('read_aloud') },
    { id: 'sign', icon: PenTool, label: t(loc, 'common_tool_fill_sign', 'Fill & Sign'), bg: dark ? '#2a2042' : '#f1ecfe', fg: '#7c3aed', act: () => onLaunchTool('fill_sign') },
    { id: 'create', icon: FilePlus2, label: t(loc, 'common_tool_create', 'Create PDF'), bg: dark ? '#402124' : '#fdedee', fg: '#e11d48', act: () => onLaunchTool('create') },
    { id: 'organize', icon: LayoutGrid, label: t(loc, 'common_tool_organize', 'Organize pages'), bg: dark ? '#24341e' : '#edf6e8', fg: '#4d7c0f', act: () => onLaunchTool('organize') },
    { id: 'combine', icon: Combine, label: t(loc, 'common_tool_combine', 'Combine files'), bg: dark ? '#262344' : '#eeeeff', fg: '#4f46e5', act: () => onLaunchTool('combine') },
    { id: 'scan', icon: ScanLine, label: t(loc, 'common_tool_scan', 'Scan'), bg: dark ? '#16353a' : '#e6f7f9', fg: '#0e7490', act: () => onLaunchTool('scan') }
  ];

  return (
    <div className="scroll-body">
      <header className="top-bar">
        <img src="/icon-rounded.png" alt="Leafbind" className="brand-icon" />
        <span className="brand-title">{t(loc, 'app_name', 'Leafbind')}</span>
        <button className="icon-btn raised" aria-label={t(loc, 'home_settings', 'Settings')} onClick={onOpenSettings}>
          <UserRound size={20} />
        </button>
      </header>

      {!wasmReady && (
        <div className="wasm-banner">
          <strong>Web engine artifact not loaded yet:</strong> Run the <code>Web Build</code> GitHub Actions workflow to compile{' '}
          <code>apps/leafbind-web</code> into WebAssembly for full PDF rendering and editing. All UI, storage, theme, i18n, and tool dialogs are ready.
        </div>
      )}

      <h1 className="welcome-heading">
        {files.length === 0 ? t(loc, 'home_welcome', 'Welcome') : t(loc, 'home_welcome_back', 'Welcome back')}
      </h1>

      <div className="section-label">{t(loc, 'home_start_with_tool', 'Start with a tool')}</div>
      <div className="carousel">
        {carousel.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} className="tool-tile" onClick={item.act}>
              <div className="tool-tile-box" style={{ background: item.bg, color: item.fg }}>
                <Icon size={24} />
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="tabs-bar">
        <button className={`tab-btn ${subTab === 'recent' ? 'active' : ''}`} onClick={() => setSubTab('recent')}>
          {t(loc, 'home_list_recent', 'Recent')}
        </button>
        <button className={`tab-btn ${subTab === 'starred' ? 'active' : ''}`} onClick={() => setSubTab('starred')}>
          {t(loc, 'home_list_starred', 'Starred')}
        </button>
        <button className={`tab-btn ${subTab === 'device' ? 'active' : ''}`} onClick={() => setSubTab('device')}>
          {t(loc, 'home_list_on_device', 'On device')}
        </button>
        <div className="spacer" />
        <button className="icon-btn" title="Toggle grid/list" onClick={onToggleGrid}>
          {prefs.gridView ? <List size={18} /> : <LayoutGrid size={18} />}
        </button>
        {subTab === 'recent' && files.length > 0 && (
          <button className="icon-btn" title={t(loc, 'home_clear_recent', 'Clear recent')} onClick={onClearRecent}>
            <Trash2 size={18} />
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="empty-state">
          {subTab === 'starred' ? <Star size={36} /> : subTab === 'device' ? <Smartphone size={36} /> : <Clock size={36} />}
          <h3>
            {subTab === 'starred'
              ? t(loc, 'home_no_starred_title', 'No starred files')
              : subTab === 'device'
                ? t(loc, 'home_device_files_title', 'Local folders')
                : t(loc, 'home_no_recent_title', 'No recent files')}
          </h3>
          <p>
            {subTab === 'starred'
              ? t(loc, 'home_no_starred_body', 'Star important PDFs to keep them handy here.')
              : subTab === 'device'
                ? 'Choose a folder on your device (Chrome/Edge) or open PDFs directly. Everything stays local.'
                : t(loc, 'home_no_recent_body', 'Open a PDF or drop a file anywhere in the window to get started.')}
          </p>
          <button className="btn primary" onClick={subTab === 'device' ? onPickFolder : onBrowsePdf}>
            {subTab === 'device' ? t(loc, 'home_add_folder', 'Add folder') : t(loc, 'home_open_file', 'Open file')}
          </button>
        </div>
      ) : prefs.gridView ? (
        <div className="file-grid">
          {visible.map((entry) => (
            <div key={entry.key} className="file-card" onClick={() => onOpenFile(entry)} role="button" tabIndex={0}>
              {entry.thumbDataUrl ? (
                <img src={entry.thumbDataUrl} alt="" style={{ width: '100%', height: 140, objectFit: 'contain', background: '#fff', borderRadius: 6 }} />
              ) : (
                <div className="file-thumb" style={{ width: '100%', height: 120, fontSize: 14 }}>PDF</div>
              )}
              <div className="file-name">{entry.name.replace(/\.pdf$/i, '')}</div>
              <div className="file-sub" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>{formatBytes(entry.size)}</span>
                <button
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStar(entry);
                  }}
                >
                  <Star size={14} fill={entry.starred ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="file-list">
          {visible.map((entry) => (
            <div key={entry.key} className="file-row" onClick={() => onOpenFile(entry)} role="button" tabIndex={0}>
              {entry.thumbDataUrl ? (
                <img src={entry.thumbDataUrl} alt="" className="file-thumb" />
              ) : (
                <div className="file-thumb">PDF</div>
              )}
              <div className="file-meta">
                <div className="file-name">{entry.name.replace(/\.pdf$/i, '')}</div>
                <div className="file-sub">
                  PDF • {new Date(entry.lastOpened).toLocaleDateString()} • {formatBytes(entry.size)} • {entry.location}
                </div>
              </div>
              <button
                className="icon-btn"
                aria-label="Star"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(entry);
                }}
              >
                <Star size={18} fill={entry.starred ? '#f59e0b' : 'none'} color={entry.starred ? '#f59e0b' : 'currentColor'} />
              </button>
              <button
                className="icon-btn"
                aria-label="Remove"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFile(entry);
                }}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      <button className="fab" aria-label="New or open" onClick={() => setFabOpen(true)}>
        <Plus size={26} />
      </button>

      {fabOpen && (
        <div className="backdrop" onClick={() => setFabOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Quick Actions</h3>
              <button className="icon-btn" onClick={() => setFabOpen(false)}>✕</button>
            </div>
            <button className="sheet-row" onClick={() => { setFabOpen(false); onBrowsePdf(); }}><FolderOpen size={20} /> Open PDF file</button>
            <button className="sheet-row" onClick={() => { setFabOpen(false); onLaunchTool('create'); }}><FilePlus2 size={20} /> Create PDF (blank, images, text, Office)</button>
            <button className="sheet-row" onClick={() => { setFabOpen(false); onLaunchTool('scan'); }}><ScanLine size={20} /> Scan document with camera</button>
            <button className="sheet-row" onClick={() => { setFabOpen(false); onLaunchTool('combine'); }}><Combine size={20} /> Combine multiple PDFs</button>
          </div>
        </div>
      )}
    </div>
  );
}
