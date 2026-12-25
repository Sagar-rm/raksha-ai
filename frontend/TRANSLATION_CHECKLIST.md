# Translation catalog checklist

Each check covers 87 source keys, JSON parsing, JavaScript syntax, native script,
empty or repeated values, and accidental English copies. The five catalogs
present in the Git baseline retain all 20 original values per language.

| Language | Code | Catalog checked |
|---|---|---|
| English | en | 87/87 |
| Hindi | hi | 87/87 |
| Bengali | bn | 87/87 |
| Telugu | te | 87/87 |
| Tamil | ta | 87/87 |
| Marathi | mr | 87/87 |
| Gujarati | gu | 87/87 |
| Kannada | kn | 87/87 |
| Malayalam | ml | 87/87 |
| Punjabi | pa | 87/87 |
| Odia | or | 87/87 |
| Assamese | as | 87/87 |
| Urdu | ur | 87/87 |
| Nepali | ne | 87/87 |
| Sanskrit | sa | 87/87 |
| Konkani | gom | 87/87 |
| Maithili | mai | 87/87 |
| Dogri | doi | 87/87 |
| Bodo | brx | 87/87 |
| Kashmiri | kas | 87/87 |
| Sindhi | sd | 87/87 |
| Manipuri | mni | 87/87 |
| Santali | sat | 87/87 |

All translations are drafts awaiting native-speaker review. Prioritize SOS,
evacuation, safety status, shelter availability and responder actions. No
emergency translations have been officially verified. Script checks cannot
establish meaning, regional usage, grammar or suitability in an emergency.

## Verification scope

- The 23 JSON files in `src/locales/` have 2,001 entries altogether. Each file
  was checked separately, then imported and checked against `t()` one at a time.
  All 100 original values matched the Git baseline. The tests read the JSON
  independently so missing entries cannot pass through English fallback.
- The catalog covers a defined set of UI terms. Navigation, dashboard headings
  and quick actions, the language selector and selected VANI controls use them.
  English literals remain in forms, notifications, status text, VANI prompts
  and other screens. These counts do not measure translation of every screen.
- Chrome with mocked authentication and API responses: switched all 23 languages
  on the citizen dashboard at 390, 1280 and 1366 pixels. Checked reload persistence,
  `lang`, `dir`, quick actions heading, VANI link and navigation bounds. No page
  errors or horizontal overflow detected in the final run. RTL: `ur`, `sd`, `kas`.
- VANI tests cover the outgoing language code, native input and rendering of a
  mocked reply for each option. No live provider calls were made in this pass.
  Live response accuracy and availability remain unverified.
- Prioritize review of Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri
  (Meetei Mayek), Nepali, Sanskrit, Santali (Ol Chiki) and Sindhi with native
  speakers before using these drafts for safety decisions.

## Repeatable checks

Run from `frontend/`:

| Command | Result |
|---|---|
| `npm test -- languageHelper LanguageSwitcher Vani.test.jsx` | 55 passed, including 26 catalog/helper tests |
| `npm test` | 136 passed across 18 files |
| `npm run lint` | Passed |
| `VITE_API_URL=/ npm run build` | Passed; 798.05 kB minified JS chunk exceeds Vite's 500 kB warning threshold |

The full test suite still emitted React `act()` warnings in Family, Rescue
and Admin tests and a refused localhost connection on port 8000.
