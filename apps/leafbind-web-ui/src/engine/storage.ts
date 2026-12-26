import type { AppPreferences, StoredDigitalId, StoredFileEntry, UserBookmark } from '../types/leafbind';
import { DEFAULT_PREFS } from '../types/leafbind';

const DB_NAME = 'leafbind-db';
const DB_VERSION = 1;

const STORE_META = 'meta';
const STORE_FILES = 'files';
const STORE_BLOBS = 'blobs';
const STORE_HANDLES = 'handles';
const STORE_BOOKMARKS = 'bookmarks';
const STORE_IDS = 'digital_ids';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
      if (!db.objectStoreNames.contains(STORE_FILES)) db.createObjectStore(STORE_FILES, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS);
      if (!db.objectStoreNames.contains(STORE_HANDLES)) db.createObjectStore(STORE_HANDLES);
      if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) db.createObjectStore(STORE_BOOKMARKS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_IDS)) db.createObjectStore(STORE_IDS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(store: string, value: T, key?: IDBValidKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    if (key !== undefined) tx.objectStore(store).put(value, key);
    else tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(store: string, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function opfsWrite(key: string, bytes: Uint8Array): Promise<boolean> {
  if (!('storage' in navigator) || typeof navigator.storage.getDirectory !== 'function') return false;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('leafbind-docs', { create: true });
    const fh = await dir.getFileHandle(encodeURIComponent(key), { create: true });
    const writable = await fh.createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function opfsRead(key: string): Promise<Uint8Array | null> {
  if (!('storage' in navigator) || typeof navigator.storage.getDirectory !== 'function') return null;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('leafbind-docs', { create: false });
    const fh = await dir.getFileHandle(encodeURIComponent(key), { create: false });
    const file = await fh.getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}

async function opfsDelete(key: string): Promise<void> {
  if (!('storage' in navigator) || typeof navigator.storage.getDirectory !== 'function') return;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('leafbind-docs', { create: false });
    await dir.removeEntry(encodeURIComponent(key));
  } catch {
    // ignore missing file
  }
}

export async function loadPrefs(): Promise<AppPreferences> {
  try {
    const saved = await idbGet<Partial<AppPreferences>>(STORE_META, 'prefs');
    return { ...DEFAULT_PREFS, ...(saved ?? {}) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(prefs: AppPreferences): Promise<void> {
  await idbPut(STORE_META, prefs, 'prefs');
}

export async function listFiles(): Promise<StoredFileEntry[]> {
  const rows = await idbAll<StoredFileEntry>(STORE_FILES);
  return rows.sort((a, b) => b.lastOpened - a.lastOpened);
}

export async function putFile(
  entry: StoredFileEntry,
  bytes: Uint8Array,
  handle?: FileSystemFileHandle
): Promise<void> {
  await idbPut(STORE_FILES, entry);
  const storedInOpfs = await opfsWrite(entry.key, bytes);
  if (!storedInOpfs) {
    await idbPut(STORE_BLOBS, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), entry.key);
  }
  if (handle) {
    await idbPut(STORE_HANDLES, handle, entry.key);
  }
}

export async function updateFileMeta(entry: StoredFileEntry): Promise<void> {
  await idbPut(STORE_FILES, entry);
}

export async function getFileBytes(key: string): Promise<Uint8Array | null> {
  const opfs = await opfsRead(key);
  if (opfs) return opfs;
  const buf = await idbGet<ArrayBuffer>(STORE_BLOBS, key);
  return buf ? new Uint8Array(buf) : null;
}

export async function removeFile(key: string): Promise<void> {
  await idbDelete(STORE_FILES, key);
  await idbDelete(STORE_BLOBS, key);
  await idbDelete(STORE_HANDLES, key);
  await opfsDelete(key);
}

export async function clearRecentFiles(): Promise<void> {
  const all = await listFiles();
  for (const f of all) {
    if (!f.starred && f.source === 'recent') {
      await removeFile(f.key);
    }
  }
}

export async function trySaveInPlace(key: string, bytes: Uint8Array): Promise<boolean> {
  const handle = await idbGet<FileSystemFileHandle>(STORE_HANDLES, key);
  if (!handle) return false;
  try {
    const anyHandle = handle as FileSystemFileHandle & {
      queryPermission?: (opts: { mode: string }) => Promise<string>;
      requestPermission?: (opts: { mode: string }) => Promise<string>;
    };
    const perm = (await anyHandle.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
    const finalPerm = perm === 'granted' ? perm : (await anyHandle.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
    if (finalPerm !== 'granted') return false;
    const w = await handle.createWritable();
    await w.write(new Uint8Array(bytes));
    await w.close();
    await opfsWrite(key, bytes);
    return true;
  } catch {
    return false;
  }
}

export function downloadBytes(name: string, bytes: Uint8Array, mime: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function listBookmarks(fileKey?: string): Promise<UserBookmark[]> {
  const all = await idbAll<UserBookmark>(STORE_BOOKMARKS);
  return all.filter((b) => !fileKey || b.fileKey === fileKey).sort((a, b) => a.page - b.page);
}

export async function addBookmark(bm: UserBookmark): Promise<void> {
  await idbPut(STORE_BOOKMARKS, bm);
}

export async function deleteBookmark(id: string): Promise<void> {
  await idbDelete(STORE_BOOKMARKS, id);
}

export async function listDigitalIds(): Promise<StoredDigitalId[]> {
  return idbAll<StoredDigitalId>(STORE_IDS);
}

export async function saveDigitalId(id: StoredDigitalId): Promise<void> {
  await idbPut(STORE_IDS, id);
}

export async function removeDigitalId(id: string): Promise<void> {
  await idbDelete(STORE_IDS, id);
}

export async function listTrustedCerts(): Promise<string[]> {
  return (await idbGet<string[]>(STORE_META, 'trusted_certs')) ?? [];
}

export async function addTrustedCert(sha256: string): Promise<void> {
  const current = new Set(await listTrustedCerts());
  current.add(sha256);
  await idbPut(STORE_META, Array.from(current), 'trusted_certs');
}

export async function pickLocalFilesWithHandles(accept = '.pdf'): Promise<Array<{ name: string; bytes: Uint8Array; handle?: FileSystemFileHandle }>> {
  const win = window as Window & {
    showOpenFilePicker?: (opts: Record<string, unknown>) => Promise<FileSystemFileHandle[]>;
  };
  if (accept === '.pdf' && typeof win.showOpenFilePicker === 'function') {
    const handles = await win.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'PDF documents', accept: { 'application/pdf': ['.pdf'] } }]
    });
    const out: Array<{ name: string; bytes: Uint8Array; handle?: FileSystemFileHandle }> = [];
    for (const h of handles) {
      const f = await h.getFile();
      out.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), handle: h });
    }
    return out;
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const list = Array.from(input.files ?? []);
      const out = await Promise.all(
        list.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))
      );
      resolve(out);
    };
    input.click();
  });
}

export async function pickDirectoryPdfs(): Promise<Array<{ name: string; bytes: Uint8Array; handle: FileSystemFileHandle; location: string }>> {
  const win = window as Window & {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    throw new Error('FOLDER_PICKER_UNSUPPORTED');
  }
  const dir = await win.showDirectoryPicker();
  const out: Array<{ name: string; bytes: Uint8Array; handle: FileSystemFileHandle; location: string }> = [];
  const entries = (dir as FileSystemDirectoryHandle & { values: () => AsyncIterable<FileSystemHandle> }).values();
  for await (const entry of entries) {
    if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.pdf')) {
      const fh = entry as FileSystemFileHandle;
      const f = await fh.getFile();
      out.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), handle: fh, location: dir.name });
    }
  }
  return out;
}
