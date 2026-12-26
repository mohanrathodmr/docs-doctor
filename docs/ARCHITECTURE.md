# DocsDoctor Architecture

DocsDoctor is a zero-dependency static web app. There is no build step, no
CDN, no framework and no server: open `index.html` (or serve the folder) and
everything runs in the browser. The same analysis code also runs under Node
for unit tests.

## Module map

```text
index.html                  App shell: sidebar + 8 module views (semantic HTML)
assets/css/styles.css       Warm-dark theme, responsive layout, print styles
assets/js/utils.js          Pure helpers: escapeHtml, debounce, download, dates
assets/js/analyzer.js       Pure analysis logic (no DOM) — scoring, links,
                            readability, fix generator, safe markdown preview
assets/js/store.js          localStorage persistence (settings, history, draft)
assets/js/charts.js         Dependency-free bar-chart renderer
assets/js/app.js            UI wiring: navigation, rendering, events
tests/analyzer.test.js      Node built-in test runner suite (22 tests)
docs/SCORING.md             The transparent 100-point scoring formula
.github/workflows/ci.yml    Syntax check + tests on Node 20 and 22
```

Scripts are plain (non-module) files loaded in dependency order —
`utils → analyzer → store → charts → app` — so the app also works from
`file://` without a server or bundler. Each file exposes one namespace
(`DDUtils`, `DDAnalyzer`, `DDStore`, `DDCharts`).

## Data flow

```mermaid
flowchart LR
    A[Paste / upload .md] --> B[analyzer.analyze]
    B --> C[Structure score<br/>10 checks, 100 pts]
    B --> D[Link & format issues]
    B --> E[Readability stats]
    C --> F[Dashboard + history]
    D --> F
    E --> F
    B --> G[generateFix<br/>existing sections + TODO templates]
    G --> H[Edit + safe preview]
    H --> I[Download README.md]
    F --> J[(localStorage)]
```

## Key design decisions

1. **Pure analyzer.** `analyzer.js` never touches the DOM. Every function
   takes markdown text and returns plain data, which is what makes the
   Node unit tests possible without a browser or test framework.
2. **Privacy by construction.** No network calls exist in the codebase.
   Uploaded files are read with `FileReader`; history stores scores and
   check results, not document text (only the current draft is kept, so a
   refresh does not lose work).
3. **Safe preview.** `renderMarkdown()` HTML-escapes the entire input
   first, then applies a small markdown subset. Only
   `http/https/mailto/anchor/relative` URLs become links, so pasted
   markdown cannot inject script (covered by XSS unit tests).
4. **Honest heuristics.** Scoring checks document *structure*, not
   correctness. Readability is a labelled estimate. Relative links are
   "verify manually" because the browser cannot see a repository.
   See [SCORING.md](SCORING.md).
5. **Accessibility.** Skip link, ARIA labels/live regions, visible focus
   rings, full keyboard operation (including `Alt+1…8` module switching),
   `prefers-reduced-motion` support and a print stylesheet for reports.

## Persistence schema (`localStorage` key `docs-doctor-v1`)

```json
{
  "settings": { "maxLineLength": 120, "passScore": 70, "autosaveHistory": true },
  "history":  [ { "id": "…", "name": "README.md", "score": 85, "grade": "Good",
                  "errorCount": 0, "warnCount": 2, "wordCount": 420,
                  "when": "2026-12-26T…", "checks": [ … ] } ],
  "draft":    { "name": "README.md", "text": "…" }
}
```

History is capped at 100 entries. If storage is unavailable (private mode,
quota), the app keeps working in memory for the session.

## Testing

```bash
node --test tests/analyzer.test.js   # 22 tests, zero dependencies
```

CI (`.github/workflows/ci.yml`) runs `node --check` on every JS file, the
unit tests on Node 20 and 22, and verifies that every asset referenced by
`index.html` exists.
