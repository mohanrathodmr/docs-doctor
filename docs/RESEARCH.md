# Research Notes — Why DocsDoctor Exists

These notes summarise the problem space qualitatively. They intentionally
avoid invented statistics: where a claim would need a survey or citation we
do not have, it is phrased as an observation from maintaining and reviewing
student/open-source projects, not as a measured fact.

## The pain: READMEs fail at the same few points

Reviewing beginner and student repositories, the same gaps repeat:

1. **No install commands** — or commands buried in a paragraph, so a visitor
   cannot run the project in the first minute.
2. **A one-line description** ("my college project") that never says what
   the project does or who it is for.
3. **Localhost demo links** (`http://localhost:3000`) pasted from the
   author's own machine, dead for every reader.
4. **Screenshots without alt text**, or no visual at all for UI projects.
5. **No license**, which legally blocks reuse even when the author intended
   to share.
6. **Heading chaos** — multiple H1s, H1→H3 jumps — which breaks
   screen-reader navigation and GitHub's table of contents.

None of these need deep expertise to fix; they need to be *noticed* and
*explained in plain language at the moment of writing*. That is the gap
DocsDoctor targets: paste a README, see exactly which visitor questions it
fails to answer, and get a repaired skeleton in the same sitting.

## Existing tools and where they stop

| Tool type | Examples | What they do well | The gap DocsDoctor fills |
|---|---|---|---|
| Markdown style linters | markdownlint | Consistent formatting rules in CI | Style, not completeness; CLI output assumes expertise; no score, no fix generation |
| Prose linters | Vale, alex | Tone, inclusive language, style guides | Sentence-level advice; do not check install/usage/license presence |
| Link checkers | lychee, markdown-link-check | Live dead-link detection | Network/CI oriented; say nothing about missing sections |
| README generators | readme generators/templates | Produce a starting skeleton | Start from blank; do not analyse or preserve an existing README |
| Hosted "README score" sites | various | Quick number | Often opaque formula, upload required, no per-point explanation |

DocsDoctor's difference is the combination, in one offline page:

- **Completeness model, not style rules** — weighted by visitor drop-off
  (see [METHOD.md](METHOD.md)), with the formula published.
- **Per-point explanations** — every check states what was found, the rule,
  and how to earn the points back, in beginner-friendly language.
- **Repair, not just report** — the fix generator merges the author's own
  sections into a complete skeleton instead of replacing their work.
- **Private by construction** — no upload, no account, no network; safe for
  unpublished or coursework READMEs.
- **Same engine in tests and browser** — the scoring a user sees is the
  scoring CI verifies.

## What DocsDoctor deliberately does not do

- **Live link fetching** (privacy + offline use) — use lychee in CI.
- **Prose/style linting** — use Vale/markdownlint; duplicating them would
  dilute the completeness focus.
- **AI rewriting** — templates are marked `TODO` rather than filled with
  invented claims about someone else's project. Honest placeholders beat
  fluent fiction in documentation.
- **Repository crawling** — DocsDoctor analyses the document you give it,
  not your whole repo, so it works before the first commit.

## Open questions for future work

- Multi-language heading detection (Hindi/Spanish READMEs are currently
  under-scored; see METHOD limitations).
- Whether warn-half-points or a continuous scale better motivates fixes —
  needs user feedback, not assumption.
- Optional in-browser anchor validation against GitHub's slug rules for
  emoji/unicode headings.
