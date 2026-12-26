import { useEffect, useRef, useState } from 'react';
import { Camera, Download, Lock, RotateCw, Trash2 } from 'lucide-react';
import type { AppPreferences, DocumentInfo, LocaleCode, StoredDigitalId, ThemeChoice } from '../types/leafbind';
import { engine } from '../engine/client';
import { downloadBytes, pickLocalFilesWithHandles, removeDigitalId, saveDigitalId } from '../engine/storage';
import { LOCALE_NAMES } from '../i18n';

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="sheet-row" onClick={() => onChange(!checked)}>
      <span style={{ flex: 1, fontSize: 14 }}>{label}</span>
      <div className={`switch ${checked ? 'on' : ''}`} />
    </button>
  );
}

export function SettingsModal({
  prefs,
  digitalIds,
  onUpdatePrefs,
  onRefreshIds,
  onClose,
  onToast
}: {
  prefs: AppPreferences;
  digitalIds: StoredDigitalId[];
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onRefreshIds: () => Promise<void>;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'general' | 'extra' | 'ids' | 'about'>('general');

  const importP12 = async () => {
    const picked = await pickLocalFilesWithHandles('.p12,.pfx');
    if (picked.length === 0) return;
    const pwd = window.prompt('Password for digital ID (used only to inspect — never stored):', '') ?? '';
    try {
      const info = await engine.digitalIdInfo(picked[0].bytes, pwd);
      await saveDigitalId({
        id: info.sha256,
        info,
        p12Bytes: picked[0].bytes.buffer.slice(picked[0].bytes.byteOffset, picked[0].bytes.byteOffset + picked[0].bytes.byteLength) as ArrayBuffer,
        addedAt: Date.now()
      });
      await onRefreshIds();
      onToast(`Imported ${info.name}`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Could not import digital ID');
    }
  };

  return (
    <div className="backdrop center" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header"><h3>Settings</h3><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="chip-row" style={{ marginBottom: 14 }}>
          {(['general', 'extra', 'ids', 'about'] as const).map((k) => (
            <button key={k} className={`chip ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              {k === 'general' ? 'General' : k === 'extra' ? 'Extra Features' : k === 'ids' ? 'Digital IDs' : 'About'}
            </button>
          ))}
        </div>

        {tab === 'general' && (
          <>
            <label style={{ fontSize: 13 }}>Theme</label>
            <div className="chip-row" style={{ margin: '6px 0 12px' }}>
              {(['system', 'light', 'dark'] as ThemeChoice[]).map((c) => (
                <button key={c} className={`chip ${prefs.theme === c ? 'active' : ''}`} onClick={() => onUpdatePrefs({ theme: c })}>
                  {c}
                </button>
              ))}
            </div>
            <label style={{ fontSize: 13 }}>Language</label>
            <select
              className="field"
              value={prefs.locale}
              onChange={(e) => onUpdatePrefs({ locale: e.target.value as LocaleCode })}
              style={{ margin: '6px 0 12px' }}
            >
              {LOCALE_NAMES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
            <label style={{ fontSize: 13 }}>Author name (for comments & stamps)</label>
            <input
              className="field"
              value={prefs.authorName}
              placeholder="Your name"
              onChange={(e) => onUpdatePrefs({ authorName: e.target.value })}
              style={{ margin: '6px 0 12px' }}
            />
            <SwitchRow label="E-ink mode (high-contrast B&W, zero motion)" checked={prefs.eInk} onChange={(v) => onUpdatePrefs({ eInk: v })} />
            <SwitchRow label="Night mode (inverted page colors)" checked={prefs.nightMode} onChange={(v) => onUpdatePrefs({ nightMode: v })} />
            <SwitchRow label="Snap drawings to shapes" checked={prefs.shapeSnap} onChange={(v) => onUpdatePrefs({ shapeSnap: v })} />
            <SwitchRow label="Stylus draws while fingers scroll" checked={prefs.stylusScrollsWithFinger} onChange={(v) => onUpdatePrefs({ stylusScrollsWithFinger: v })} />
          </>
        )}

        {tab === 'extra' && (
          <>
            <SwitchRow label="Show status bar inside documents" checked={prefs.showStatusBarInDocs} onChange={(v) => onUpdatePrefs({ showStatusBarInDocs: v })} />
            <SwitchRow label="Show number of search results" checked={prefs.showSearchCount} onChange={(v) => onUpdatePrefs({ showSearchCount: v })} />
            <SwitchRow label="Offer two-page spreads on small screens" checked={prefs.enableTwoPagesOnPhone} onChange={(v) => onUpdatePrefs({ enableTwoPagesOnPhone: v })} />
            <SwitchRow label="Show Document properties in viewer menu" checked={prefs.enableDocumentProperties} onChange={(v) => onUpdatePrefs({ enableDocumentProperties: v })} />
          </>
        )}

        {tab === 'ids' && (
          <>
            <button className="btn primary" style={{ marginBottom: 12 }} onClick={() => void importP12()}>
              Import .p12 / .pfx Digital ID
            </button>
            {digitalIds.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No digital IDs saved on this device.</p>
            ) : (
              digitalIds.map((d) => (
                <div key={d.id} className="sheet-row">
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{d.info.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{d.info.algorithm} • {d.info.issuer}</div>
                  </div>
                  <button className="icon-btn" onClick={() => void removeDigitalId(d.id).then(onRefreshIds)}><Trash2 size={16} /></button>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'about' && (
          <div style={{ fontSize: 13, lineHeight: 1.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <img src="/icon-rounded.png" alt="Leafbind" style={{ width: 40, height: 40, borderRadius: 10 }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 16 }}>Leafbind Web</div>
                <div style={{ color: 'var(--text-secondary)' }}>Local-first PWA • Rust engine {engine.version}</div>
              </div>
            </div>
            <p>Leafbind runs entirely inside your browser via WebAssembly, OPFS, and IndexedDB. No files are uploaded anywhere.</p>
            <p>Built on the open-source <strong>PdfCraft</strong> Rust engine (<code>MIT OR Apache-2.0</code>, by storytold and contributors).</p>
            <p style={{ color: 'var(--text-secondary)' }}>
              Open-source components: Inter &amp; Dancing Script (OFL-1.1), Lucide icons (ISC), ocrs OCR models (CC-BY-SA-4.0), Foxit fonts &amp; Adobe CMaps (BSD-3-Clause). Not affiliated with Adobe.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function ToolModal({
  tool,
  doc,
  prefs,
  onUpdatePrefs,
  onClose,
  onOpenBytes,
  onRefreshDoc,
  onToast
}: {
  tool: string;
  doc: DocumentInfo | null;
  prefs: AppPreferences;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onClose: () => void;
  onOpenBytes: (name: string, bytes: Uint8Array) => Promise<void>;
  onRefreshDoc: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [textTitle, setTextTitle] = useState('Untitled');
  const [textBody, setTextBody] = useState('');
  const [exportTab, setExportTab] = useState<'document' | 'image' | 'data'>('document');
  const [exportFmt, setExportFmt] = useState<string>('docx');
  const [exportDpi, setExportDpi] = useState<200 | 300>(prefs.imageExportDpi);
  const [exportQuality, setExportQuality] = useState<90 | 100>(prefs.imageExportQuality);
  const [exportPagesText, setExportPagesText] = useState('1');
  const [password, setPassword] = useState('');
  const [cropMargin, setCropMargin] = useState(36);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOn, setCameraOn] = useState(false);

  const parseExportPages = (raw: string, total: number): number[] => {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed || trimmed === 'all') return Array.from({ length: total }, (_, i) => i);
    const out = new Set<number>();
    for (const part of trimmed.split(',')) {
      const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) continue;
      const a = Math.max(1, Math.min(total, Number(m[1])));
      const b = m[2] ? Math.max(1, Math.min(total, Number(m[2]))) : a;
      for (let p = Math.min(a, b); p <= Math.max(a, b); p++) out.add(p - 1);
    }
    return Array.from(out).sort((x, y) => x - y);
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const requireDoc = () => {
    if (!doc) {
      onToast('Open a PDF first to use this tool.');
      return false;
    }
    return true;
  };

  return (
    <div className="backdrop center" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h3 style={{ textTransform: 'capitalize' }}>{tool.replace('_', ' ')}</h3>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>

        {tool === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const bytes = await engine.createBlank(612, 792, 1);
                  await onOpenBytes('blank.pdf', bytes);
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'Create failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Blank US Letter PDF
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                const imgs = await pickLocalFilesWithHandles('image/png,image/jpeg');
                if (imgs.length === 0) return;
                setBusy(true);
                try {
                  const bytes = await engine.createFromImages(imgs);
                  await onOpenBytes('images.pdf', bytes);
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'Image import failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              From Images (PNG / JPEG)
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                const files = await pickLocalFilesWithHandles('.docx,.xlsx,.pptx,.rtf');
                if (files.length === 0) return;
                setBusy(true);
                try {
                  const bytes = await engine.createFromOffice(files[0].name, files[0].bytes);
                  await onOpenBytes(files[0].name.replace(/\.[^.]+$/, '.pdf'), bytes);
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'Office conversion failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              From Office Document (.docx / .xlsx / .pptx / .rtf)
            </button>
            <input className="field" placeholder="Document title" value={textTitle} onChange={(e) => setTextTitle(e.target.value)} />
            <textarea className="field" rows={4} placeholder="Type text to turn into a PDF…" value={textBody} onChange={(e) => setTextBody(e.target.value)} />
            <button
              className="btn primary"
              disabled={busy || !textBody.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  const bytes = await engine.createFromText(textTitle, textBody);
                  await onOpenBytes(`${textTitle || 'document'}.pdf`, bytes);
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'Create failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Create from Text
            </button>
          </div>
        )}

        {tool === 'combine' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Pick two or more PDFs to merge entirely on your device.</p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.pdf';
                input.multiple = true;
                input.onchange = async () => {
                  const list = Array.from(input.files ?? []);
                  if (list.length < 2) {
                    onToast('Pick at least 2 PDF files.');
                    return;
                  }
                  setBusy(true);
                  try {
                    const items = await Promise.all(list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
                    const bytes = await engine.combinePdfs(items);
                    await onOpenBytes('combined.pdf', bytes);
                    onClose();
                  } catch (e) {
                    onToast(e instanceof Error ? e.message : 'Combine failed');
                  } finally {
                    setBusy(false);
                  }
                };
                input.click();
              }}
            >
              Choose PDFs & Combine
            </button>
          </div>
        )}

        {tool === 'compress' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Creates a smaller copy locally without modifying your original.</p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                if (!requireDoc() || !doc) return;
                setBusy(true);
                try {
                  const out = await engine.compress(doc.id);
                  downloadBytes(doc.name.replace(/\.pdf$/i, '-compressed.pdf'), out, 'application/pdf');
                  onToast('Compressed copy downloaded');
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'Compress failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Download size={16} /> Compress & Download
            </button>
          </div>
        )}

        {tool === 'password' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input className="field" type="password" placeholder="New open password (AES-256)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn primary"
                disabled={busy || !password}
                onClick={async () => {
                  if (!requireDoc() || !doc) return;
                  await engine.applyAction(doc.id, { kind: 'protect', open_password: password, owner_password: password, copy: true });
                  await onRefreshDoc();
                  onToast('Password set (save to write encrypted file)');
                  onClose();
                }}
              >
                <Lock size={16} /> Set password
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  if (!requireDoc() || !doc) return;
                  await engine.applyAction(doc.id, { kind: 'remove_protection' });
                  await onRefreshDoc();
                  onToast('Password removed');
                  onClose();
                }}
              >
                Remove password
              </button>
            </div>
          </div>
        )}

        {tool === 'crop' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 13 }}>Trim margins (points): {cropMargin} pt</label>
            <input type="range" min="0" max="120" value={cropMargin} onChange={(e) => setCropMargin(Number(e.target.value))} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn primary"
                onClick={async () => {
                  if (!requireDoc() || !doc) return;
                  await engine.applyAction(doc.id, {
                    kind: 'crop_page',
                    pages: doc.pages.map((_, i) => i),
                    box: 'crop',
                    margins: [cropMargin, cropMargin, cropMargin, cropMargin],
                    reset: false
                  });
                  await onRefreshDoc();
                  onToast('Pages cropped');
                  onClose();
                }}
              >
                Apply to all pages
              </button>
              <button
                className="btn"
                onClick={async () => {
                  if (!requireDoc() || !doc) return;
                  await engine.applyAction(doc.id, { kind: 'crop_page', pages: doc.pages.map((_, i) => i), box: 'crop', reset: true });
                  await onRefreshDoc();
                  onToast('Crop reset');
                  onClose();
                }}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {tool === 'organize' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!doc ? (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Open a PDF first.</p>
            ) : (
              <>
                <div className="chip-row">
                  <button className="btn" onClick={() => void engine.applyAction(doc.id, { kind: 'reverse_pages', pages: doc.pages.map((_, i) => i) }).then(onRefreshDoc)}>Reverse all</button>
                  <button className="btn" onClick={() => void engine.applyAction(doc.id, { kind: 'insert_blank_page', at: doc.pages.length }).then(onRefreshDoc)}>+ Blank page</button>
                </div>
                {doc.pages.map((p, i) => (
                  <div key={i} className="sheet-row">
                    <span style={{ flex: 1 }}>Page {p.label} ({Math.round(p.width)}×{Math.round(p.height)} pt, {p.rotation}°)</span>
                    <button className="icon-btn" title="Rotate 90°" onClick={() => void engine.applyAction(doc.id, { kind: 'rotate_pages', pages: [i], degrees: 90 }).then(onRefreshDoc)}><RotateCw size={16} /></button>
                    <button className="icon-btn" title="Delete page" disabled={doc.pages.length <= 1} onClick={() => void engine.applyAction(doc.id, { kind: 'delete_pages', pages: [i] }).then(onRefreshDoc)}><Trash2 size={16} /></button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tool === 'export' && (() => {
          const docFormats = [
            { ext: 'docx', label: 'Word (docx)' },
            { ext: 'rtf', label: 'Rich Text Format (rtf)' },
            { ext: 'xlsx', label: 'Excel (xlsx)' },
            { ext: 'pptx', label: 'PowerPoint (pptx)' },
            { ext: 'html', label: 'HTML (html)' },
            { ext: 'md', label: 'Markdown (md)' },
            { ext: 'txt', label: 'Plain text (txt)' }
          ];
          const imgFormats = [
            { ext: 'jpg', label: 'JPEG (jpg)' },
            { ext: 'png', label: 'PNG (png)' },
            { ext: 'tif', label: 'TIFF (tif)' }
          ];
          const dataFormats = [
            { ext: 'csv', label: 'Form data CSV (csv)' },
            { ext: 'xfdf', label: 'XFDF (xfdf)' },
            { ext: 'fdf', label: 'FDF (fdf)' },
            { ext: 'xml', label: 'XML form data (xml)' },
            { ext: 'tsv', label: 'Tab-delimited form data (tsv)' }
          ];
          const activeList = exportTab === 'document' ? docFormats : exportTab === 'image' ? imgFormats : dataFormats;
          const copyBlocked = Boolean(doc && exportTab !== 'image' && doc.encrypted && !doc.allows_copying);
          const selectedFmt = activeList.some((x) => x.ext === exportFmt) ? exportFmt : activeList[0].ext;

          const mimeByExt: Record<string, string> = {
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            rtf: 'application/rtf',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            html: 'text/html',
            md: 'text/markdown',
            txt: 'text/plain;charset=utf-8',
            csv: 'text/csv;charset=utf-8',
            xml: 'application/xml',
            tsv: 'text/tab-separated-values;charset=utf-8',
            xfdf: 'application/vnd.adobe.xfdf',
            fdf: 'application/vnd.fdf',
            jpg: 'image/jpeg',
            png: 'image/png',
            tif: 'image/tiff'
          };

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="tabs-bar" style={{ marginTop: 0 }}>
                <button
                  className={`tab-btn ${exportTab === 'document' ? 'active' : ''}`}
                  onClick={() => { setExportTab('document'); setExportFmt('docx'); }}
                >
                  Document
                </button>
                <button
                  className={`tab-btn ${exportTab === 'image' ? 'active' : ''}`}
                  onClick={() => { setExportTab('image'); setExportFmt(prefs.lastImageFormat); }}
                >
                  Image
                </button>
                <button
                  className={`tab-btn ${exportTab === 'data' ? 'active' : ''}`}
                  onClick={() => { setExportTab('data'); setExportFmt('csv'); }}
                >
                  Form data
                </button>
              </div>

              {copyBlocked && (
                <div style={{ fontSize: 13, color: 'var(--red)', padding: '4px 2px' }}>
                  This document&apos;s security settings don&apos;t allow exporting its text or form data. Export images of its pages instead.
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {activeList.map((f) => (
                  <button
                    key={f.ext}
                    className="sheet-row"
                    style={{ padding: '9px 8px' }}
                    onClick={() => setExportFmt(f.ext)}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        border: `2px solid ${selectedFmt === f.ext ? 'var(--accent)' : 'var(--divider)'}`,
                        background: selectedFmt === f.ext ? 'var(--accent)' : 'transparent',
                        flexShrink: 0
                      }}
                    />
                    <span style={{ fontSize: 14 }}>{f.label}</span>
                  </button>
                ))}
              </div>

              {exportTab === 'image' && (
                <>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Pages (e.g. <code>all</code> or <code>1, 3-5</code>)</div>
                  <input
                    className="field"
                    value={exportPagesText}
                    onChange={(e) => setExportPagesText(e.target.value)}
                    placeholder="all or 1, 3-5"
                  />
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Image resolution</div>
                  <div className="chip-row">
                    <button className={`chip ${exportDpi === 200 ? 'active' : ''}`} onClick={() => setExportDpi(200)}>Standard · 200 DPI</button>
                    <button className={`chip ${exportDpi === 300 ? 'active' : ''}`} onClick={() => setExportDpi(300)}>Print · 300 DPI</button>
                  </div>
                  {selectedFmt === 'jpg' && (
                    <>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>JPEG quality</div>
                      <div className="chip-row">
                        <button className={`chip ${exportQuality === 90 ? 'active' : ''}`} onClick={() => setExportQuality(90)}>High · 90%</button>
                        <button className={`chip ${exportQuality === 100 ? 'active' : ''}`} onClick={() => setExportQuality(100)}>Maximum · 100%</button>
                      </div>
                    </>
                  )}
                </>
              )}

              {status && <span className="pill">{status}</span>}

              <button
                className="btn primary"
                disabled={busy || copyBlocked}
                onClick={async () => {
                  if (!requireDoc() || !doc) return;
                  setBusy(true);
                  try {
                    const stem = doc.name.replace(/\.pdf$/i, '');
                    if (exportTab === 'image') {
                      const imgFmt = selectedFmt as 'jpg' | 'png' | 'tif';
                      onUpdatePrefs({ lastImageFormat: imgFmt, imageExportDpi: exportDpi, imageExportQuality: exportQuality });
                      const pages = parseExportPages(exportPagesText, doc.pages.length);
                      if (pages.length === 0) {
                        onToast(`Choose pages between 1 and ${doc.pages.length}.`);
                        return;
                      }
                      for (let n = 0; n < pages.length; n++) {
                        setStatus(`Exporting page ${n + 1} of ${pages.length}…`);
                        const bytes = await engine.exportImage(doc.id, pages[n], exportDpi, imgFmt, exportQuality);
                        downloadBytes(`${stem}_${pages[n] + 1}.${imgFmt}`, bytes, mimeByExt[imgFmt]);
                      }
                      onToast(`Exported ${pages.length} ${imgFmt.toUpperCase()} image(s)`);
                    } else if (exportTab === 'data') {
                      const dataFmt = selectedFmt as 'csv' | 'tsv' | 'xml' | 'xfdf' | 'fdf';
                      const includeComments = dataFmt === 'xfdf' || dataFmt === 'fdf';
                      const bytes = await engine.exportData(doc.id, dataFmt, includeComments, true);
                      downloadBytes(`${stem}.${dataFmt}`, bytes, mimeByExt[dataFmt]);
                      onToast(`Exported ${dataFmt.toUpperCase()}`);
                    } else if (selectedFmt === 'txt') {
                      const txt = await engine.exportText(doc.id);
                      downloadBytes(`${stem}.txt`, new TextEncoder().encode(txt), mimeByExt.txt);
                      onToast('Exported TXT');
                    } else {
                      const bytes = await engine.exportOffice(doc.id, selectedFmt as 'docx' | 'xlsx' | 'pptx' | 'rtf' | 'html' | 'md');
                      downloadBytes(`${stem}.${selectedFmt}`, bytes, mimeByExt[selectedFmt]);
                      onToast(`Exported ${selectedFmt.toUpperCase()}`);
                    }
                    onClose();
                  } catch (e) {
                    onToast(e instanceof Error ? e.message : 'Export failed');
                  } finally {
                    setStatus('');
                    setBusy(false);
                  }
                }}
              >
                <Download size={16} /> Export
              </button>
            </div>
          );
        })()}

        {tool === 'ocr' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Lazily downloads and caches the 12 MB offline OCR models (`ocrs`, CC-BY-SA-4.0) into browser Cache Storage on first use, then adds a searchable text layer to page 1.
            </p>
            {status && <span className="pill">{status}</span>}
            <button
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                if (!requireDoc() || !doc) return;
                setBusy(true);
                try {
                  await engine.ensureOcrLoaded(setStatus);
                  setStatus('Recognizing text on page 1…');
                  const words = await engine.runOcrPage(doc.id, 0, 220);
                  await onRefreshDoc();
                  onToast(`Recognized ${words} words on page 1`);
                  onClose();
                } catch (e) {
                  onToast(e instanceof Error ? e.message : 'OCR failed');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Run Offline OCR on Page 1
            </button>
          </div>
        )}

        {tool === 'scan' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {cameraOn && <video ref={videoRef} autoPlay playsInline style={{ width: '100%', borderRadius: 12, background: '#000' }} />}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn primary"
                onClick={async () => {
                  try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                    streamRef.current = stream;
                    setCameraOn(true);
                    setTimeout(() => {
                      if (videoRef.current) videoRef.current.srcObject = stream;
                    }, 50);
                  } catch {
                    onToast('Camera unavailable; choose a photo file instead.');
                  }
                }}
              >
                <Camera size={16} /> Open Camera
              </button>
              {cameraOn && (
                <button
                  className="btn primary"
                  onClick={async () => {
                    const v = videoRef.current;
                    if (!v) return;
                    const c = document.createElement('canvas');
                    c.width = v.videoWidth || 1280;
                    c.height = v.videoHeight || 720;
                    c.getContext('2d')?.drawImage(v, 0, 0);
                    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
                    if (!blob) return;
                    const bytes = new Uint8Array(await blob.arrayBuffer());
                    const pdf = await engine.createFromImages([{ name: 'scan.jpg', bytes }]);
                    await onOpenBytes('scan.pdf', pdf);
                    onClose();
                  }}
                >
                  Capture & Create PDF
                </button>
              )}
              <button
                className="btn"
                onClick={async () => {
                  const imgs = await pickLocalFilesWithHandles('image/png,image/jpeg');
                  if (imgs.length === 0) return;
                  const pdf = await engine.createFromImages(imgs);
                  await onOpenBytes('scan.pdf', pdf);
                  onClose();
                }}
              >
                Upload Photo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
