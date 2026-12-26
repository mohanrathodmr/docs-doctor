# DocsDoctor Scoring Formula

The README score is a **transparent structure heuristic** out of 100 points.
It answers "does this README contain the sections a new visitor needs?",
not "is this a good project?" or "are the instructions correct?".

**Pass = full points · Warn = half points · Fail = 0 points**

| # | Check | Points | Pass | Warn | Fail |
|---|-------|--------|------|------|------|
| 1 | Title (H1) | 10 | Exactly one `# Title` | Multiple H1s, or title only as H2 | No title heading |
| 2 | Description | 10 | Opening prose paragraph ≥ 80 chars | 30–79 chars | Missing or < 30 chars |
| 3 | Badges | 5 | ≥ 2 badge images (shields.io etc.) | 1 badge | None |
| 4 | Features | 10 | Features heading with ≥ 3 list items | Heading or list, but thin | Neither |
| 5 | Installation | 15 | Install/Setup section with a code block | Section without commands, or commands without a heading | No install guidance |
| 6 | Usage | 15 | Usage section ≥ 80 chars | Section present but thin | Missing |
| 7 | Code examples | 10 | ≥ 2 fenced code blocks | 1 code block | None |
| 8 | Screenshots | 5 | Screenshot/demo image or section | Some other image | No images (badges excluded) |
| 9 | Contributing | 10 | Contributing section or `CONTRIBUTING.md` link | Only mentioned | Absent |
| 10 | License | 10 | License section naming a license (MIT, Apache, GPL, BSD, ISC, MPL, Unlicense) | Section without a name, or name without a section | Absent |
| | **Total** | **100** | | | |

Grades: **90+ Excellent · 75+ Good · 55+ Needs work · 35+ Weak · below 35 Very weak.**

Worked examples (also the in-app Samples, verified by unit tests):

- The invented "good" sample scores **100/100** with zero link errors.
- The invented "weak" sample scores **3/100** — it earns only half of the
  screenshots points for having an image (without alt text).

## Link & format checks (not scored, reported separately)

- **Errors:** empty link target, malformed target/URL, `javascript:`/`data:`
  schemes, localhost / `127.0.0.1` links, `file:` links, Windows paths.
  Bare URLs in prose are extracted too, so a pasted `http://localhost:3000`
  is caught even without markdown link syntax.
- **Warnings:** image without alt text, non-descriptive link text
  ("click here"), anchor that matches no heading, heading-level jumps
  (H1 → H3), missing/multiple H1.
- **Info:** relative links (verify the file exists — the browser cannot see
  your repo), duplicate headings, prose lines over the configurable length
  threshold (default 120 chars; code and tables ignored), missing trailing
  newline.

Links are **never fetched**. A well-formed link can still be dead; use a
CI link checker (e.g. lychee) if you need live verification.

## Readability estimate

Computed on prose only (code blocks, images and markdown syntax stripped):

- Words, sentences, average sentence length, sentences over 25 words.
- **Flesch Reading Ease** = `206.835 − 1.015 × (words ÷ sentences)
  − 84.6 × (syllables ÷ words)`, with a vowel-group syllable heuristic.
  Shown only when there are at least 20 words — otherwise the UI says
  "not enough prose" instead of inventing a number.
- **Flesch–Kincaid grade** and reading time at 200 words/minute.
- Code-vs-prose character ratio.

Technical vocabulary lowers Flesch scores; most real READMEs land between
30 and 60. Treat the number as a relative signal when editing, not a target.
