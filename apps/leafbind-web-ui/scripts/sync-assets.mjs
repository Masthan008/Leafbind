import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(webRoot, '..', '..');
const resDir = path.join(repoRoot, 'apps', 'pdfcraft-android', 'android', 'app', 'src', 'main', 'res');
const localesOut = path.join(webRoot, 'src', 'i18n', 'locales');
const publicDir = path.join(webRoot, 'public');

fs.mkdirSync(localesOut, { recursive: true });
fs.mkdirSync(path.join(publicDir, 'fonts'), { recursive: true });
fs.mkdirSync(path.join(publicDir, 'models'), { recursive: true });

function unescapeAndroid(raw) {
  return raw
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseStringsXml(xml) {
  const out = {};
  const strRe = /<string\s+[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  for (const m of xml.matchAll(strRe)) {
    out[m[1]] = unescapeAndroid(m[2].trim());
  }
  const pluralRe = /<plurals\s+[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/plurals>/g;
  for (const m of xml.matchAll(pluralRe)) {
    const items = {};
    for (const im of m[2].matchAll(/<item\s+quantity="([^"]+)"[^>]*>([\s\S]*?)<\/item>/g)) {
      items[im[1]] = unescapeAndroid(im[2].trim());
    }
    if (items.one) out[`${m[1]}__one`] = items.one;
    if (items.other) out[`${m[1]}__other`] = items.other;
  }
  return out;
}

const localeFolders = [
  ['values', 'en'],
  ['values-ar', 'ar'],
  ['values-de', 'de'],
  ['values-es', 'es'],
  ['values-fr', 'fr'],
  ['values-it', 'it'],
  ['values-pt-rBR', 'pt-BR'],
  ['values-sk', 'sk']
];

let count = 0;
for (const [folder, code] of localeFolders) {
  const src = path.join(resDir, folder, 'strings.xml');
  if (!fs.existsSync(src)) continue;
  const parsed = parseStringsXml(fs.readFileSync(src, 'utf8'));
  fs.writeFileSync(path.join(localesOut, `${code}.json`), JSON.stringify(parsed, null, 2) + '\n', 'utf8');
  count++;
}

const copies = [
  ['assets/app-icon/leafbind/leafbind-512.png', 'public/icon-512.png'],
  ['assets/app-icon/leafbind/leafbind-rounded-512.png', 'public/icon-rounded.png'],
  ['assets/fonts/Inter-Regular.ttf', 'public/fonts/Inter-Regular.ttf'],
  ['assets/fonts/Inter-Medium.ttf', 'public/fonts/Inter-Medium.ttf'],
  ['assets/fonts/Inter-SemiBold.ttf', 'public/fonts/Inter-SemiBold.ttf'],
  ['assets/fonts/DancingScript.ttf', 'public/fonts/DancingScript.ttf'],
  ['assets/models/text-detection.rten', 'public/models/text-detection.rten'],
  ['assets/models/text-recognition.rten', 'public/models/text-recognition.rten']
];

let copied = 0;
for (const [srcRel, dstRel] of copies) {
  const src = path.join(repoRoot, srcRel);
  const dst = path.join(webRoot, dstRel);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
    copied++;
  }
}

console.log(`Synced ${count} Android string locales and ${copied} assets into apps/leafbind-web-ui.`);
