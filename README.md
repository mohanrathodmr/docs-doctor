# DocsDoctor — Documentation Quality System

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![CI](https://img.shields.io/badge/CI-node--test-brightgreen.svg)
![Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)
![PWA](https://img.shields.io/badge/PWA-manifest-informational.svg)

DocsDoctor analyses README files entirely in your browser and explains every
point it awards: a transparent 100-point structure score, link and format
checks, readability statistics, and a fix generator that merges your existing
sections into a complete skeleton with clearly marked TODO templates for the
gaps. Nothing you paste is uploaded anywhere — there is no server and no
network call in the codebase.

**Live demo:** https://docs-doctor-scorpion21.vercel.app/

## Features

- **README Analyzer** — paste markdown or upload `.md`/`.txt`; 10 structure
  checks (title, description, badges, features, install, usage, code
  examples, screenshots, contributing, license), each pass/warn/fail with
  the exact rule and points shown.
- **Link & Format Checker** — malformed/empty links, localhost and `file:`
  URLs (including bare URLs in prose), unsafe schemes, broken anchors,
  heading-level jumps, multiple H1s, missing image alt text, long lines.
- **Readability Stats** — word/sentence counts, average sentence length,
  Flesch Reading Ease and grade-level estimates (labelled as heuristics),
  reading time, code-vs-prose ratio.
- **Fix Generator** — keeps your sections word-for-word, inserts TODO
  templates for missing ones, editable draft, XSS-safe markdown preview,
  one-click `README.md` download, re-score before you commit.
- **Samples** — an invented good README (scores 100) vs a weak one (scores 3),
  compared check by check.
- **Dashboard, History & Reports** — score history chart, averages, JSON and
  markdown report export, all persisted in `localStorage` only.
- **CLI for CI** — `cli/docsdoctor.py` (Python 3.8+ standard library only)
  ports the same 10-check scoring to the terminal: human or `--json`
  report, `--min-score` gate, exit code 0/1/2 for pipelines. This repo's
  own README is gated at 80/100 by `.github/workflows/docs.yml`.
- **Accessible & responsive** — skip link, ARIA live regions, visible focus,
  `Alt+1…8` keyboard module switching, mobile sidebar, print stylesheet,
  PWA manifest, zero dependencies and no CDN assets.

## Feature matrix

| Capability | DocsDoctor | Typical README linter |
|---|---|---|
| Runs fully offline / in browser | ✅ | ❌ (CLI/CI) |
| Explains every scoring point | ✅ | ⚠️ often opaque |
| Link shape checks (localhost, malformed) | ✅ | ✅ |
| Live dead-link fetching | ❌ by design (privacy) | ✅ |
| Readability estimate | ✅ | ❌ |
| Generates a fixed README skeleton | ✅ | ❌ |
| Preserves your existing sections verbatim | ✅ | ❌ |
| History + report export | ✅ local only | ⚠️ |

## How it works

```mermaid
flowchart LR
    A[Paste / upload .md] --> B[analyzer.analyze]
    B --> C[Structure score<br/>10 checks, 100 pts]
    B --> D[Link & format issues]
    B --> E[Readability stats]
    C --> F[Dashboard + history]
    B --> G[generateFix]
    G --> H[Edit + safe preview]
    H --> I[Download README.md]
    F --> J[(localStorage)]
```

The analysis engine (`assets/js/analyzer.js`) is pure logic with no DOM
access, so the identical code runs in the browser and in Node unit tests.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map,
[docs/SCORING.md](docs/SCORING.md) for the full formula,
[docs/METHOD.md](docs/METHOD.md) for why the weights are what they are, and
[docs/RESEARCH.md](docs/RESEARCH.md) for how DocsDoctor differs from existing linters.

## Screenshots

![Screenshot placeholder of the DocsDoctor analyzer with a 92 out of 100 score ring](docs/screenshot.svg)

> Placeholder artwork — replace `docs/screenshot.svg` with a real capture
> before publishing. The current design is an editorial cover (huge serif
> masthead, numbered feature rows) with a red verdict score in the Analyzer.

## Installation

No build step and no dependencies. Clone and open, or serve statically:

```bash
git clone https://github.com/mohanrathodmr/docs-doctor.git
cd docs-doctor
# option A: just open index.html in a browser
# option B: serve it (recommended for the PWA manifest)
npx serve .
```

Optional — install the CLI (Python 3.8+, no dependencies):

```bash
./install.sh                 # installs `docsdoctor` to ~/.local/bin
docsdoctor README.md --min-score 80
# or with Docker:
docker build -t docsdoctor .
docker run --rm -v "$PWD:/work" docsdoctor README.md --min-score 80
```

## Usage

1. Open the **README Analyzer**, paste your markdown or upload a file.
2. Read the per-check results — each row shows points earned and the rule.
3. Open **Link & Format Checker** for localhost links, heading jumps and
   missing alt text; check **Readability** for sentence length.
4. In **Fix Generator**, generate the improved skeleton, fill in the
   `TODO` templates, re-score the draft, then download `README.md`.
5. Export a JSON/markdown report from **History & Reports** if you want a
   record. Try the **Samples** module first to see the scoring in action.

Run the test suite (Node 20+, zero dependencies):

```bash
node --test tests/analyzer.test.js
python3 -m unittest discover -s cli   # CLI tests
python3 cli/docsdoctor.py README.md --min-score 80   # score any README
```

## Tech stack

- **Web app:** vanilla HTML/CSS/JavaScript, no build step. Self-hosted
  Fraunces + Inter fonts; editorial photography via Unsplash, served
  locally from `assets/img/`. Motion is progressive enhancement:
  [Anime.js](https://animejs.com) loads from a CDN for split-text,
  staggered reveals and spring button returns, and `assets/js/motion.js`
  falls back to IntersectionObserver + CSS if the CDN is unavailable.
  `prefers-reduced-motion` disables all of it. See [DESIGN.md](DESIGN.md)
  for the full design system.
- **Analysis engine:** `assets/js/analyzer.js` — pure logic, no DOM, so the
  identical code runs in the browser and in Node unit tests.
- **CLI:** `cli/docsdoctor.py` — Python 3.8+ standard library only, a
  check-for-check port of the web scoring for terminal/CI use.
- **Persistence:** browser `localStorage` only. There is no backend, no
  database and no SQL — nothing you paste is uploaded anywhere.
- **CI/hosting:** GitHub Actions (Node tests, Python CLI tests, own-README
  score gate); the static site is hosted on Vercel.

## Honest limitations

- Scoring is a **structure heuristic**, not a quality judgement: it cannot
  tell whether your install commands actually work.
- Links are checked for **shape only** and never fetched, so a well-formed
  link can still be dead. Relative links are flagged "verify manually".
- Readability uses a syllable-counting heuristic; technical terms skew it.
  Most real READMEs score 30–60 on Flesch — that is normal.
- The fix generator inserts **templates**, not invented content about your
  project; you still write the missing sections.
- History and drafts live in one browser's `localStorage` (max 100 history
  entries); clearing site data deletes them. Export reports to keep records.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Please
run `node --test tests/analyzer.test.js` before opening a pull request, and
add a test for any new check or scoring change. Scoring changes must also
update [docs/SCORING.md](docs/SCORING.md).

## Maintainer

Built and maintained by **Mohan Rathod**
([@mohanrathodmr](https://github.com/mohanrathodmr)), final-year B.E.
CSE (AI & ML) student. Issues and pull requests are the best way to reach
the maintainer.

## Credits

- Motion patterns (border beam, marquee, animated text, bento) were
  inspired by [Magic UI](https://magicui.design) and
  [React Bits](https://reactbits.dev) and re-implemented originally in
  vanilla CSS/JS — no component code was copied.
- The editor figure is an original line illustration drawn for this
  project in the hand-drawn spirit of
  [Open Peeps](https://www.openpeeps.com) (CC0) and
  [unDraw](https://undraw.co); no third-party artwork is included.
- Photography via [Unsplash](https://unsplash.com), credited in captions.

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.
