import i18n, { type Resource, type ResourceLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';

/**
 * Languages = the files in ./locales (it.json, en.json, …). Adding a language means adding a file:
 * see docs/translations.md. Each bundle is a separate chunk, loaded only when needed.
 */
const bundles = import.meta.glob<ResourceLanguage>('./locales/*.json', { import: 'default' });

export const FALLBACK_LANGUAGE = 'en';
export const SUPPORTED_LANGUAGES = Object.keys(bundles)
  .map((path) => path.match(/\/([\w-]+)\.json$/)![1]!)
  .sort();

const STORAGE_KEY = 'open-inventory.language';

function storedLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Explicit choice (saved in this browser) → first supported language among the browser's preferred
 * ones (exact tag, then base language: "it-CH" → "it") → English.
 */
export function detectLanguage(
  stored: string | null = storedLanguage(),
  preferred: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages,
  supported: readonly string[] = SUPPORTED_LANGUAGES,
): string {
  if (stored && supported.includes(stored)) return stored;
  for (const tag of preferred) {
    const lower = tag.toLowerCase();
    const match =
      supported.find((l) => l.toLowerCase() === lower) ??
      supported.find((l) => l === lower.split('-')[0]);
    if (match) return match;
  }
  return FALLBACK_LANGUAGE;
}

async function load(lang: string): Promise<ResourceLanguage> {
  const loader = bundles[`./locales/${lang}.json`];
  if (!loader) throw new Error(`Unsupported language: ${lang}`);
  return loader();
}

function applyToDocument(lang: string) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/** Loads the language (and the English fallback) and starts i18next. Call once before rendering. */
export async function initI18n(lang: string = detectLanguage()) {
  const langs = [...new Set([lang, FALLBACK_LANGUAGE])];
  const resources: Resource = {};
  for (const l of langs) resources[l] = { translation: await load(l) };
  await i18n.use(initReactI18next).init({
    resources,
    lng: lang,
    fallbackLng: FALLBACK_LANGUAGE,
    interpolation: { escapeValue: false },
  });
  applyToDocument(lang);
  return i18n;
}

/** Changes language now and remembers the choice in this browser. */
export async function setLanguage(lang: string) {
  if (!i18n.hasResourceBundle(lang, 'translation')) {
    i18n.addResourceBundle(lang, 'translation', await load(lang));
  }
  await i18n.changeLanguage(lang);
  applyToDocument(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Private mode or storage disabled: the choice lasts until the page is reloaded.
  }
}

/** Native name of every supported language, for the selector (read from each bundle). */
export async function languageNames(): Promise<{ code: string; name: string }[]> {
  return Promise.all(
    SUPPORTED_LANGUAGES.map(async (code) => {
      const bundle = (await load(code)) as { language?: { name?: string } };
      return { code, name: bundle.language?.name ?? code };
    }),
  );
}

export default i18n;
