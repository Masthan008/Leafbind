import { useCallback, useEffect, useState } from 'react';
import { Folder, House, LayoutGrid, Search } from 'lucide-react';
import type {
  AppPreferences,
  DocumentInfo,
  HomeTab,
  StoredDigitalId,
  StoredFileEntry,
  UserBookmark
} from './types/leafbind';
import { DEFAULT_PREFS } from './types/leafbind';
import { bitmapToDataUrl, engine } from './engine/client';
import {
  clearRecentFiles,
  downloadBytes,
  getFileBytes,
  listBookmarks,
  listDigitalIds,
  listFiles,
  loadPrefs,
  pickDirectoryPdfs,
  pickLocalFilesWithHandles,
  putFile,
  removeFile,
  savePrefs,
  trySaveInPlace,
  updateFileMeta
} from './engine/storage';
import { isRtlLocale, t } from './i18n';
import { HomeView } from './components/HomeView';
import { FilesView, SearchView, ToolsView } from './components/FilesToolsSearch';
import { ViewerView } from './components/ViewerView';
import { SettingsModal, ToolModal } from './components/ToolModals';

export function App() {
  const [prefs, setPrefs] = useState<AppPreferences>(DEFAULT_PREFS);
  const [wasmReady, setWasmReady] = useState(false);
  const [tab, setTab] = useState<HomeTab>('home');
  const [files, setFiles] = useState<StoredFileEntry[]>([]);
  const [digitalIds, setDigitalIds] = useState<StoredDigitalId[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentInfo | null>(null);
  const [activeKey, setActiveKey] = useState<string>('');
  const [bookmarks, setBookmarks] = useState<UserBookmark[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const refreshFiles = useCallback(async () => {
    setFiles(await listFiles());
  }, []);

  const refreshIds = useCallback(async () => {
    setDigitalIds(await listDigitalIds());
  }, []);

  const refreshBookmarks = useCallback(async () => {
    if (!activeKey) return;
    setBookmarks(await listBookmarks(activeKey));
  }, [activeKey]);

  const updatePrefs = useCallback(async (patch: Partial<AppPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePrefs(next);
      return next;
    });
  }, []);

  // Apply theme & RTL direction
  useEffect(() => {
    const resolvedTheme = prefs.eInk
      ? 'eink'
      : prefs.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : prefs.theme;
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dir = isRtlLocale(prefs.locale) ? 'rtl' : 'ltr';
    document.documentElement.lang = prefs.locale;
  }, [prefs.theme, prefs.eInk, prefs.locale]);

  // Bootstrap prefs, library, WASM engine, and PWA launchQueue
  useEffect(() => {
    void loadPrefs().then(setPrefs);
    void refreshFiles();
    void refreshIds();
    void engine.init().then((res) => setWasmReady(res.ready));

    const win = window as Window & {
      launchQueue?: { setConsumer: (cb: (params: { files?: FileSystemFileHandle[] }) => void) => void };
    };
    win.launchQueue?.setConsumer(async (params) => {
      const handle = params.files?.[0];
      if (!handle) return;
      const f = await handle.getFile();
      const bytes = new Uint8Array(await f.arrayBuffer());
      await openPdfBytes(f.name, bytes, handle);
    });
  }, [refreshFiles, refreshIds]);

  const openPdfBytes = useCallback(
    async (name: string, bytes: Uint8Array, handle?: FileSystemFileHandle, source: StoredFileEntry['source'] = 'recent', location = 'Browser storage') => {
      const key = `${name}:${bytes.byteLength}`;
      let thumbDataUrl: string | undefined;
      if (engine.ready) {
        try {
          const thumb = await engine.fileThumbnail(bytes, 140);
          thumbDataUrl = bitmapToDataUrl(thumb);
        } catch {
          // Thumbnail is optional
        }
      }
      const entry: StoredFileEntry = {
        key,
        name,
        size: bytes.byteLength,
        lastOpened: Date.now(),
        starred: false,
        location,
        thumbDataUrl,
        source
      };
      await putFile(entry, bytes, handle);
      await refreshFiles();

      if (!engine.ready) {
        showToast('Saved locally. Run the Web Build GitHub Action to enable WASM rendering.');
        return;
      }

      try {
        const info = await engine.open(name, bytes);
        setActiveDoc(info);
        setActiveKey(key);
        setBookmarks(await listBookmarks(key));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg === 'NEEDS_PASSWORD') {
          const pwd = window.prompt(`Password required to open ${name}:`);
          if (!pwd) return;
          try {
            const info = await engine.open(name, bytes, pwd);
            setActiveDoc(info);
            setActiveKey(key);
            setBookmarks(await listBookmarks(key));
          } catch {
            showToast('Wrong password.');
          }
        } else {
          showToast(msg);
        }
      }
    },
    [refreshFiles, showToast]
  );

  const openStoredEntry = useCallback(
    async (entry: StoredFileEntry) => {
      const bytes = await getFileBytes(entry.key);
      if (!bytes) {
        showToast('File bytes missing from browser cache.');
        return;
      }
      await updateFileMeta({ ...entry, lastOpened: Date.now() });
      await refreshFiles();
      if (!engine.ready) {
        showToast('Web engine (.wasm) not built yet. Run Web Build in GitHub Actions.');
        return;
      }
      try {
        const info = await engine.open(entry.name, bytes);
        setActiveDoc(info);
        setActiveKey(entry.key);
        setBookmarks(await listBookmarks(entry.key));
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Failed to open PDF');
      }
    },
    [refreshFiles, showToast]
  );

  const browsePdf = useCallback(async () => {
    try {
      const picked = await pickLocalFilesWithHandles('.pdf');
      if (picked.length > 0) await openPdfBytes(picked[0].name, picked[0].bytes, picked[0].handle);
    } catch {
      // user canceled picker
    }
  }, [openPdfBytes]);

  const pickFolder = useCallback(async () => {
    try {
      const found = await pickDirectoryPdfs();
      for (const f of found) {
        const key = `${f.name}:${f.bytes.byteLength}`;
        await putFile(
          { key, name: f.name, size: f.bytes.byteLength, lastOpened: Date.now(), starred: false, location: f.location, source: 'folder' },
          f.bytes,
          f.handle
        );
      }
      await refreshFiles();
      showToast(`Added ${found.length} PDF(s) from folder.`);
    } catch (e) {
      if (e instanceof Error && e.message === 'FOLDER_PICKER_UNSUPPORTED') {
        showToast('Folder access is available on Chrome/Edge. Use Open file on this browser.');
      }
    }
  }, [refreshFiles, showToast]);

  const refreshDoc = useCallback(async () => {
    if (!activeDoc) return;
    setActiveDoc(await engine.document(activeDoc.id));
  }, [activeDoc]);

  const saveActiveDoc = useCallback(
    async (asCopy = false) => {
      if (!activeDoc) return;
      const bytes = await engine.saveBytes(activeDoc.id);
      if (!asCopy && (await trySaveInPlace(activeKey, bytes))) {
        showToast('Saved back to original file.');
      } else {
        downloadBytes(asCopy ? activeDoc.name.replace(/\.pdf$/i, '-copy.pdf') : activeDoc.name, bytes, 'application/pdf');
        showToast('Downloaded updated PDF.');
      }
      await refreshDoc();
    },
    [activeDoc, activeKey, refreshDoc, showToast]
  );

  const closeActiveDoc = useCallback(async () => {
    if (activeDoc) {
      if (activeDoc.dirty) {
        try {
          const bytes = await engine.saveBytes(activeDoc.id);
          await putFile(
            {
              key: activeKey,
              name: activeDoc.name,
              size: bytes.byteLength,
              lastOpened: Date.now(),
              starred: files.find((f) => f.key === activeKey)?.starred ?? false,
              location: 'Browser storage',
              source: 'saved'
            },
            bytes
          );
        } catch {
          // ignore save error on exit
        }
      }
      await engine.close(activeDoc.id);
    }
    setActiveDoc(null);
    setActiveKey('');
    await refreshFiles();
  }, [activeDoc, activeKey, files, refreshFiles]);

  // Global keyboard shortcuts inside viewer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeDoc) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActiveDoc(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && activeDoc.undo) {
        e.preventDefault();
        void engine.undo(activeDoc.id).then(refreshDoc);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDoc, refreshDoc, saveActiveDoc]);

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (f.name.toLowerCase().endsWith('.pdf')) {
      await openPdfBytes(f.name, bytes);
    } else if (engine.ready && /\.(png|jpe?g)$/i.test(f.name)) {
      const pdf = await engine.createFromImages([{ name: f.name, bytes }]);
      await openPdfBytes(f.name.replace(/\.[^.]+$/, '.pdf'), pdf);
    } else if (engine.ready && /\.(docx|xlsx|pptx|rtf)$/i.test(f.name)) {
      const pdf = await engine.createFromOffice(f.name, bytes);
      await openPdfBytes(f.name.replace(/\.[^.]+$/, '.pdf'), pdf);
    } else if (engine.ready && /\.txt$/i.test(f.name)) {
      const pdf = await engine.createFromText(f.name.replace(/\.txt$/i, ''), new TextDecoder().decode(bytes));
      await openPdfBytes(f.name.replace(/\.txt$/i, '.pdf'), pdf);
    } else {
      showToast('Drop a PDF, image, text, or Office document.');
    }
  };

  return (
    <div
      className={`app-shell ${dragOver ? 'drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => void onDrop(e)}
    >
      {activeDoc ? (
        <ViewerView
          doc={activeDoc}
          fileKey={activeKey}
          prefs={prefs}
          bookmarks={bookmarks}
          digitalIds={digitalIds}
          onRefreshDoc={refreshDoc}
          onUpdatePrefs={(p) => void updatePrefs(p)}
          onRefreshBookmarks={refreshBookmarks}
          onSave={saveActiveDoc}
          onClose={() => void closeActiveDoc()}
          onOpenTool={(tool) => setActiveTool(tool)}
          onToast={showToast}
        />
      ) : (
        <>
          {tab === 'home' && (
            <HomeView
              prefs={prefs}
              files={files}
              wasmReady={wasmReady}
              onOpenFile={(e) => void openStoredEntry(e)}
              onBrowsePdf={() => void browsePdf()}
              onPickFolder={() => void pickFolder()}
              onToggleStar={(e) => void updateFileMeta({ ...e, starred: !e.starred }).then(refreshFiles)}
              onDeleteFile={(e) => void removeFile(e.key).then(refreshFiles)}
              onClearRecent={() => void clearRecentFiles().then(refreshFiles)}
              onToggleGrid={() => void updatePrefs({ gridView: !prefs.gridView })}
              onOpenSettings={() => setSettingsOpen(true)}
              onLaunchTool={(tool) => setActiveTool(tool)}
            />
          )}
          {tab === 'files' && (
            <FilesView
              prefs={prefs}
              files={files}
              onOpenFile={(e) => void openStoredEntry(e)}
              onBrowsePdf={() => void browsePdf()}
              onPickFolder={() => void pickFolder()}
              onToggleStar={(e) => void updateFileMeta({ ...e, starred: !e.starred }).then(refreshFiles)}
            />
          )}
          {tab === 'tools' && <ToolsView prefs={prefs} onLaunchTool={(tool) => setActiveTool(tool)} />}
          {tab === 'search' && <SearchView prefs={prefs} files={files} onOpenFile={(e) => void openStoredEntry(e)} />}

          <nav className="bottom-nav">
            <button className={`nav-item ${tab === 'home' ? 'active' : ''}`} onClick={() => setTab('home')}>
              <House size={21} />
              <span>{t(prefs.locale, 'home_tab_home', 'Home')}</span>
            </button>
            <button className={`nav-item ${tab === 'files' ? 'active' : ''}`} onClick={() => setTab('files')}>
              <Folder size={21} />
              <span>{t(prefs.locale, 'home_tab_files', 'Files')}</span>
            </button>
            <button className={`nav-item ${tab === 'tools' ? 'active' : ''}`} onClick={() => setTab('tools')}>
              <LayoutGrid size={21} />
              <span>{t(prefs.locale, 'home_tab_tools', 'Tools')}</span>
            </button>
            <button className={`nav-item ${tab === 'search' ? 'active' : ''}`} onClick={() => setTab('search')}>
              <Search size={21} />
              <span>{t(prefs.locale, 'home_tab_search', 'Search')}</span>
            </button>
          </nav>
        </>
      )}

      {settingsOpen && (
        <SettingsModal
          prefs={prefs}
          digitalIds={digitalIds}
          onUpdatePrefs={(p) => void updatePrefs(p)}
          onRefreshIds={refreshIds}
          onClose={() => setSettingsOpen(false)}
          onToast={showToast}
        />
      )}

      {activeTool && (
        <ToolModal
          tool={activeTool}
          doc={activeDoc}
          prefs={prefs}
          onUpdatePrefs={(p) => void updatePrefs(p)}
          onClose={() => setActiveTool(null)}
          onOpenBytes={async (name, bytes) => {
            await openPdfBytes(name, bytes, undefined, 'saved', 'Created in Leafbind');
          }}
          onRefreshDoc={refreshDoc}
          onToast={showToast}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
