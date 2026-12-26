# DocsDoctor Method — Documentation Completeness Model

DocsDoctor measures **documentation completeness**: whether a README contains
the information a first-time visitor needs to understand, install and use a
project. It deliberately does not measure prose quality, correctness or
project quality. This document explains the model, why the weights are what
they are, and where the model breaks.

## The model in one paragraph

A README is decomposed into ten structural elements (title, description,
badges, features, installation, usage, code examples, screenshots,
contributing, license). Each element is detected with deterministic rules
over the markdown AST-like structure (headings, sections, links, images,
fenced code blocks), graded **pass / warn / fail**, and awarded full, half
or zero points from a fixed 100-point budget. Every result carries three
explanations in the UI: *what was found*, *the rule*, and *why points were
gained or lost and how to earn them back*. Link/format problems and
readability are reported separately and never change the score, so the
number stays interpretable.

## Why these weights

Weights follow the order in which a new visitor's questions block adoption:

| Element | Points | Reasoning |
|---|---|---|
| Installation | 15 | The single biggest drop-off: if a visitor cannot run it, nothing else matters. Requires commands, not just a heading. |
| Usage | 15 | Installed but unusable is the second drop-off. Needs substantive content, not a stub. |
| Title | 10 | Identity and searchability; also the accessibility entry point (single H1). |
| Description | 10 | The 10-second "what and why" decision. Length-gated so one vague line does not pass. |
| Features | 10 | Capability scanning; a list of ≥3 forces concrete claims over adjectives. |
| Code examples | 10 | Developers copy-paste first and read later; ≥2 blocks usually means install + usage are both concrete. |
| Contributing | 10 | Open-source health signal; a section or `CONTRIBUTING.md` link both count. |
| License | 10 | Legal reusability. Must *name* a license — a bare "License" heading earns only half. |
| Badges | 5 | Maintenance signal (build/license/version), useful but cosmetic — deliberately cheap. |
| Screenshots | 5 | Valuable for UI projects, irrelevant for libraries — deliberately cheap so CLI tools are not punished. |

Two design choices keep the model honest:

1. **Warn = half points.** Partial credit distinguishes "section exists but
   thin" from "absent", which is the most common real-world state and the
   easiest to fix.
2. **Cheap cosmetics.** Badges + screenshots together are only 10 points, so
   a README cannot reach "Good" (75+) on decoration; install + usage +
   examples (40 points) must be real.

## Worked examples

**Weak README (in-app sample, 3/100).** No H1, a 30-character description,
no sections, a `localhost` demo link and an image without alt text. It earns
only half of the screenshots points (an image exists). The UI explains each
loss and the fix generator produces a skeleton that immediately re-scores
far higher once the TODO templates are filled.

**Good README (in-app sample, 100/100).** One H1, a two-sentence
description, two badges, a four-item feature list, install and usage
sections each with code blocks, a labelled screenshot, contributing and a
named MIT license.

**This project's own README scores 100/100** under the same rules with zero
link errors — verified by running the analyzer on it, not asserted by hand.

## Detection rules worth knowing

- Headings and links inside fenced code blocks are ignored.
- Bare URLs in prose are extracted as links, so a pasted
  `http://localhost:3000` is flagged even without markdown syntax.
- Badge images never count as screenshots.
- Section matching is keyword-based (`install`, `setup`, `getting started`,
  `quick start`, …) and case-insensitive, in English only.

## Limitations

- **Structure ≠ truth.** A README can score 100 with install commands that
  do not work. Only running them (or CI doctests) proves correctness.
- **English headings only.** A complete README in another language scores
  poorly on section detection. This is a known bias, not a judgement.
- **Monorepos and docs sites** often keep the README intentionally short
  and link out; the model under-rewards that pattern.
- **Length gates are crude.** An 80-character description can still be
  meaningless; a 60-character one can be perfect.
- **No live link checking**, by design (privacy/offline): well-formed but
  dead links pass. Pair DocsDoctor with a CI link checker for that.
- Readability (Flesch) is a heuristic estimate and is **not** part of the
  score, because technical vocabulary legitimately lowers it.

## Reproducibility

The model is fully deterministic: same input, same score, in the browser
and in Node. `tests/analyzer.test.js` pins the formula (100-point total,
half-points for warn, sample scores, edge cases), and CI runs it on every
push. Any weight change must update this file, `docs/SCORING.md` and the
tests together.
