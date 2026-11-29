import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectLanguage, FALLBACK_LANGUAGE, SUPPORTED_LANGUAGES } from './index';

type Tree = { [key: string]: string | string[] | Tree };

const dir = path.join(import.meta.dirname, 'locales');
const locales = Object.fromEntries(
  fs
    .readdirSync(dir)
    .map((f) => [
      f.replace('.json', ''),
      JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Tree,
    ]),
);

/** key → value, with nested keys flattened ("stock.types.in"). */
function flatten(tree: Tree, prefix = ''): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === 'string' || Array.isArray(v)) out.set(prefix + k, v);
    else for (const [kk, vv] of flatten(v, `${prefix}${k}.`)) out.set(kk, vv);
  }
  return out;
}

/** Plural variants (_one, _other, _few, …) count as a single key. */
const baseKey = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, '');
const placeholders = (v: string) => [...v.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();

const reference = flatten(locales[FALLBACK_LANGUAGE]!);

describe('translations', () => {
  it('every locale file is a supported language, English included', () => {
    expect(SUPPORTED_LANGUAGES).toEqual(Object.keys(locales).sort());
    expect(SUPPORTED_LANGUAGES).toContain(FALLBACK_LANGUAGE);
  });

  describe.each(Object.keys(locales).filter((l) => l !== FALLBACK_LANGUAGE))('%s', (lang) => {
    const keys = flatten(locales[lang]!);

    it('has the same keys as English (plural forms aside)', () => {
      const base = (m: Map<string, unknown>) => [...new Set([...m.keys()].map(baseKey))].sort();
      expect(base(keys)).toEqual(base(reference));
    });

    it('uses the same {{placeholders}} and keeps lists as lists', () => {
      for (const [key, value] of keys) {
        const ref = reference.get(key) ?? reference.get(`${baseKey(key)}_other`);
        if (ref === undefined) continue;
        expect(Array.isArray(value), key).toBe(Array.isArray(ref));
        if (typeof value === 'string' && typeof ref === 'string') {
          expect(placeholders(value), key).toEqual(placeholders(ref));
        }
      }
    });

    it('declares its own native name', () => {
      expect(keys.get('language.name')).toBeTruthy();
    });
  });
});

describe('detectLanguage', () => {
  const supported = ['en', 'it'];
  it.each([
    [null, ['it-IT', 'en-US'], 'it'],
    [null, ['de-CH', 'it-CH'], 'it'], // first supported among the preferred ones
    [null, ['fr-FR'], 'en'], // nothing supported → English
    [null, [], 'en'],
    ['it', ['en-US'], 'it'], // explicit choice wins
    ['xx', ['en-US'], 'en'], // stale saved choice is ignored
  ] as const)('stored=%s preferred=%j → %s', (stored, preferred, expected) => {
    expect(detectLanguage(stored, preferred, supported)).toBe(expected);
  });
});
