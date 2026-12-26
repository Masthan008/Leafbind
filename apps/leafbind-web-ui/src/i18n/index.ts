import en from './locales/en.json';
import ar from './locales/ar.json';
import de from './locales/de.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import it from './locales/it.json';
import ptBR from './locales/pt-BR.json';
import sk from './locales/sk.json';
import type { LocaleCode } from '../types/leafbind';

type Dict = Record<string, string>;

const CATALOGS: Record<LocaleCode, Dict> = {
  en,
  ar,
  de,
  es,
  fr,
  it,
  'pt-BR': ptBR,
  sk
};

export const LOCALE_NAMES: Array<{ code: LocaleCode; label: string; rtl?: boolean }> = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية', rtl: true },
  { code: 'de', label: 'Deutsch' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'sk', label: 'Slovenčina' }
];

export function isRtlLocale(locale: LocaleCode): boolean {
  return locale === 'ar';
}

export function t(locale: LocaleCode, key: string, fallback?: string, ...args: Array<string | number>): string {
  const dict = CATALOGS[locale] ?? CATALOGS.en;
  let value = dict[key] ?? CATALOGS.en[key] ?? fallback ?? key;
  args.forEach((arg, idx) => {
    value = value.replaceAll(`%${idx + 1}$s`, String(arg)).replaceAll(`%${idx + 1}$d`, String(arg));
  });
  return value;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  const units = ['KB', 'MB', 'GB'];
  let n = bytes / 1024;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u++;
  }
  return `${n.toFixed(n >= 10 ? 0 : 1)} ${units[u]}`;
}
