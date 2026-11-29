# Translations

Open Inventory's interface is translated with [i18next](https://www.i18next.com/). Every language
is a single JSON file in [`apps/web/src/i18n/locales/`](../apps/web/src/i18n/locales/):

```
apps/web/src/i18n/locales/
  en.json   English (reference and fallback)
  it.json   Italiano
```

The app finds the languages from these files on its own: adding a language means adding a file.
Each language is a separate chunk, downloaded only by users who pick it.

## How the language is chosen

1. The language picked in **Settings** (⚙ in the header), saved in the browser.
2. Otherwise, the first supported language among the browser's preferred ones. An exact match comes
   first, then the base language, so `it-CH` uses `it`.
3. Otherwise, English.

Missing keys fall back to English.

## Adding a language

1. Copy `en.json` to `<code>.json`, where `<code>` is a
   [BCP 47](https://en.wikipedia.org/wiki/IETF_language_tag) tag, e.g. `de`, `fr`, `pt-BR`.
2. Set `language.name` to the language's name **in that language** (`Deutsch`, `Français`). This is
   what the language selector shows.
3. Translate the values, never the keys.
4. Run the tests: `pnpm --filter @open-inventory/web test`. They check that your file has the same
   keys and placeholders as English.
5. Open a pull request against `develop`.

## Rules for translators

- **Placeholders** such as `{{count}}`, `{{name}}` and `{{qty}}` must stay exactly as they are.
  You can move them within the sentence.
- **Plurals** use i18next suffixes: `key_one`, `key_other`, plus `_zero`, `_two`, `_few` and
  `_many` where the language needs them (see
  [plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html)).
  English only has `_one` and `_other`. Add the forms your language needs; the tests accept any
  set of plural forms.
- **Lists** stay lists: `units.suggestions` (units of measure offered in the part form) and
  `documents.typeSuggestions` (document types offered when uploading). Localize them freely;
  `units.default` is the unit proposed for new parts.
- Keep it short: many labels must fit on a phone screen.
- Numbers, dates and prices are formatted automatically for the language (`Intl`), so don't put
  formatted numbers in the strings.

## What isn't translated

- Data entered by users: part names, reasons, categories, and so on.
- The API's own error messages. They're in English and only appear for unexpected errors; known
  errors are translated in the interface through their `errors.<code>` key.
- The API's default unit when a client creates a part without one (`pz`). The web app always sends
  the unit, using `units.default` from the user's language.
