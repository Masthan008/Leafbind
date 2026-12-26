/** Lazy loader & Cache Storage persistence for the bundled 12 MB `ocrs` `.rten` models. */

const CACHE_NAME = 'leafbind-ocr-models';
const DET_URL = '/models/text-detection.rten';
const REC_URL = '/models/text-recognition.rten';

async function fetchCachedBytes(url: string): Promise<Uint8Array> {
  if ('caches' in window) {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Failed to load OCR model: ${resp.status}`);
    await cache.put(url, resp.clone());
    return new Uint8Array(await resp.arrayBuffer());
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Failed to load OCR model: ${resp.status}`);
  return new Uint8Array(await resp.arrayBuffer());
}

export async function loadOcrModelBytes(onStatus?: (msg: string) => void): Promise<{ det: Uint8Array; rec: Uint8Array }> {
  onStatus?.('Downloading text-detection model…');
  const det = await fetchCachedBytes(DET_URL);
  onStatus?.('Downloading text-recognition model…');
  const rec = await fetchCachedBytes(REC_URL);
  return { det, rec };
}

export async function areOcrModelsCached(): Promise<boolean> {
  if (!('caches' in window)) return false;
  const cache = await caches.open(CACHE_NAME);
  const [d, r] = await Promise.all([cache.match(DET_URL), cache.match(REC_URL)]);
  return Boolean(d && r);
}
