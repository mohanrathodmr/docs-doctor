# Contributing to DocsDoctor

Thanks for helping improve documentation quality tooling. Contributions of
all sizes are welcome — bug reports, new checks, better explanations and
documentation fixes included.

## Getting started

No build step and no dependencies:

```bash
git clone https://github.com/mohanrathodmr/docs-doctor.git
cd docs-doctor
npx serve .        # or open index.html directly
node --test tests/analyzer.test.js
```

## Project layout

- `assets/js/analyzer.js` — pure analysis logic (no DOM). Most contributions
  land here and must come with tests.
- `assets/js/app.js` — UI wiring. `store.js` — localStorage.
  `charts.js` — bar charts. `utils.js` — helpers.
- `docs/METHOD.md` / `docs/SCORING.md` — the completeness model and formula.

## Rules for changes

1. **Tests first for logic.** Any new check, scoring change or parser fix
   needs a case in `tests/analyzer.test.js`, and the whole suite must pass.
2. **Scoring changes are documentation changes.** Update `docs/SCORING.md`
   and `docs/METHOD.md` in the same pull request, with reasoning for any
   weight change.
3. **Honest heuristics.** Never present an estimate as a fact in the UI.
   Label heuristics, explain rules, show formulas.
4. **Privacy stays.** No network calls, no analytics, no CDN assets.
   Analysis must keep working offline from `file://`.
5. **Accessibility stays.** Keyboard operation, ARIA labels, focus rings
   and reduced-motion support must not regress.
6. Keep commits focused and describe the user-visible change in the PR.

## Reporting bugs

Use the bug report template. A minimal markdown snippet that reproduces a
wrong score or missed issue is the most helpful thing you can include.
