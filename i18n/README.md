# Mega X interface languages

Supported interface languages are Chinese (`zh`), English (`en`) and Arabic (`ar`).
Public pages use `/zh/`, `/` and `/ar/`. Console and embedded department apps
carry `?lang=` explicitly. Language changes preserve query parameters and hashes,
including the current company, department, book and chapter.

`runtime.ts` translates authored UI text with named placeholders. Keep record IDs,
API values, enum comparisons, world data, manuscript text and user messages in
their original form. Translate a label where it is displayed; do not translate
an enum before passing it to an API. Interpolation values must be primitives;
render links and buttons as separate React elements.

Marketing templates use `en.json`, `zh.json` and `ar.json`. Shared application
copy uses Chinese source keys in `ui.en.json` and `ui.ar.json`. Existing console
resource keys remain in `console/src/i18n`. Both embedded engines have their own
UI catalogs and receive the parent language through their iframe URL.

Arabic sets `lang="ar"` and `dir="rtl"`; layout fixes belong in `layout.css` or
the owning component. Account return links must retain the selected language.

Run `npm test`, `npx tsc --noEmit` and `npm run build:cn` after editing these
resources. Tests cover locale precedence, return links, interpolation, catalog
key parity and placeholder parity. In browser acceptance, check loaded content,
language switching, dialogs, empty/error states and narrow layouts; a translated
loading message alone does not verify the destination page.
