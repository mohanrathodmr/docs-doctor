# Changelog

All notable changes to DocsDoctor are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-26

### Added

- README Analyzer: transparent 100-point structure score across 10 checks,
  each with pass/warn/fail, points, the rule, and a plain-language
  explanation of why points were gained or lost.
- Link & Format Checker: malformed/empty/unsafe links, localhost and
  `file:` URLs (including bare URLs in prose), broken anchors, heading
  hierarchy issues, missing alt text, long-line detection.
- Readability Stats: word/sentence counts, average sentence length,
  Flesch Reading Ease and grade estimates, reading time, code/prose ratio.
- Fix Generator: merges existing sections into a complete skeleton with
  TODO templates for gaps; editable draft, XSS-safe preview, re-score,
  `README.md` download.
- Samples module: invented good (100/100) vs weak (3/100) READMEs compared
  check by check.
- Dashboard with score-history chart, History & Reports with JSON/markdown
  export, Settings (line-length threshold, passing score, autosave).
- Modular structure (`assets/css`, `assets/js`: utils/analyzer/store/
  charts/app), PWA manifest, print stylesheet, keyboard navigation
  (`Alt+1…8`), debounced search, zero dependencies, no CDN.
- 23 unit tests (Node built-in runner), GitHub Actions CI on Node 20/22,
  and docs: ARCHITECTURE, SCORING, METHOD, RESEARCH.
