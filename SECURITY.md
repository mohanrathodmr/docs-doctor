# Security Policy

## Supported versions

DocsDoctor is a static, client-side app. Only the latest version on the
`main` branch receives security fixes.

## Security design

- **No server, no uploads.** Markdown is analysed locally; the codebase
  contains no network calls, analytics or third-party assets.
- **XSS-safe preview.** `renderMarkdown()` HTML-escapes all input before
  applying a small markdown subset, and only allows
  http/https/mailto/anchor/relative link targets. This is covered by unit
  tests (`tests/analyzer.test.js`).
- **Local storage only.** Settings, history (scores, not document text)
  and the current draft live in the browser's `localStorage`.

## Reporting a vulnerability

Please do not open a public issue for security problems. Contact the
maintainer privately through their GitHub profile
([@mohanrathodmr](https://github.com/mohanrathodmr)) with a description and,
if possible, a minimal markdown payload that demonstrates the issue.
You should receive a response within a few days; fixes for preview-escaping
issues are treated as top priority.
