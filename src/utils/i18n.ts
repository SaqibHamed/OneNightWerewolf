import { Language } from '../types/game';

export interface LanguageOption {
  code: Language;
  shortLabel: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français' },
  { code: 'ja', shortLabel: 'JA', nativeName: '日本語' },
  { code: 'it', shortLabel: 'IT', nativeName: 'Italiano' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español' },
] as const;

const SUPPORTED_LANGUAGE_SET = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === 'string' && SUPPORTED_LANGUAGE_SET.has(value);
}

/**
 * Type-safe 6-language lookup helper.
 */
export function tr<T = string>(lang: Language, translations: Record<Language, T>): T {
  return translations[lang] ?? translations.en;
}

const TIMEZONE_TO_LANGUAGE: Record<string, Language> = {
  // German-speaking
  'Europe/Berlin': 'de',
  'Europe/Busingen': 'de',
  'Europe/Vienna': 'de',
  'Europe/Zurich': 'de',
  'Europe/Vaduz': 'de',
  'Europe/Luxembourg': 'de',
  // French-speaking
  'Europe/Paris': 'fr',
  'Europe/Monaco': 'fr',
  'Europe/Brussels': 'fr',
  // Japanese
  'Asia/Tokyo': 'ja',
  // Italian
  'Europe/Rome': 'it',
  'Europe/San_Marino': 'it',
  'Europe/Vatican': 'it',
  // Spanish
  'Europe/Madrid': 'es',
  'Atlantic/Canary': 'es',
  'Africa/Ceuta': 'es',
  'America/Mexico_City': 'es',
  'America/Argentina/Buenos_Aires': 'es',
  'America/Bogota': 'es',
  'America/Lima': 'es',
  'America/Santiago': 'es',
};

const REGION_TO_LANGUAGE: Record<string, Language> = {
  DE: 'de',
  AT: 'de',
  CH: 'de',
  LI: 'de',
  FR: 'fr',
  MC: 'fr',
  JP: 'ja',
  IT: 'it',
  SM: 'it',
  VA: 'it',
  ES: 'es',
  MX: 'es',
  AR: 'es',
  CO: 'es',
  CL: 'es',
  PE: 'es',
};

/**
 * Automatically selects the best matching supported language for the user's region/browser.
 * Defaults to English for non-matched regions.
 */
export function detectRegionLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const primaryLocale: string =
      (Array.isArray(navigator.languages) && navigator.languages[0]) ||
      navigator.language ||
      Intl.DateTimeFormat().resolvedOptions().locale ||
      '';

    const localeParts = primaryLocale.replace(/_/g, '-').split('-');
    const baseLang = (localeParts[0] || '').toLowerCase();
    const regionCode = (
      localeParts.find((part: string, idx: number) => idx > 0 && /^[A-Za-z]{2}$/.test(part)) || ''
    ).toUpperCase();

    if (baseLang === 'de' || baseLang === 'gsw') return 'de';
    if (baseLang === 'fr') return 'fr';
    if (baseLang === 'ja') return 'ja';
    if (baseLang === 'it') return 'it';
    if (baseLang === 'es') return 'es';
    if (baseLang === 'en') {
      // Check timezone in case user in a German-speaking region has an English OS locale
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (tz && TIMEZONE_TO_LANGUAGE[tz] === 'de') return 'de';
      return 'en';
    }

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz && TIMEZONE_TO_LANGUAGE[tz]) {
      return TIMEZONE_TO_LANGUAGE[tz];
    }

    if (regionCode && REGION_TO_LANGUAGE[regionCode]) {
      return REGION_TO_LANGUAGE[regionCode];
    }

    return 'en';
  } catch {
    return 'en';
  }
}
