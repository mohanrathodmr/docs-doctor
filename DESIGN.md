# DocsDoctor — DESIGN.md

Design system for DocsDoctor: a README marked the way a magazine editor
marks a manuscript. Ivory paper, ink, one red pencil. If a change would
look at home in a generic SaaS template, it does not belong here.

## Direction

- **Metaphor:** a fashion/editorial magazine issue (Vogue-like masthead,
  cover lines, classifieds footer) applied to a developer tool.
- **Voice:** dry, honest, plain-spoken. Scores are heuristics and say so.
  Never invent totals, users, or praise.
- **References used for polish, not copied:** Mobbin / Land-book for
  landing-page hierarchy and spacing discipline; Magic UI / React Bits
  patterns (border beam, marquee, animated text, bento) re-implemented
  originally in vanilla CSS/JS; Open Peeps (CC0) / unDraw for the
  hand-drawn illustration spirit (the editor figure is original artwork
  drawn for this project, credited on the page).

## Colour

| Token        | Value     | Use                                   |
|--------------|-----------|---------------------------------------|
| `--ivory`    | `#f6f1e7` | Page background ("paper")             |
| `--ivory-2`  | `#efe7d8` | Recessed fills, quote tile            |
| `--paper`    | `#fbf8f1` | Panels and bento tiles                |
| `--ink`      | `#14120e` | Text, black sections, primary buttons |
| `--ink-2`    | `#3d382e` | Body copy                             |
| `--muted`    | `#7a7263` | Captions, kickers, metadata           |
| `--line`     | `#ddd3bf` | Hairlines                             |
| `--line-dark`| `#c9bda2` | Stronger hairlines / borders          |
| `--red`      | `#c8102e` | The editor's pencil — sparingly       |
| `--red-dark` | `#9c0c24` | Red text on ivory (contrast)          |
| `--taupe`    | `#8a7f6a` | Warn states                           |

Rules: no gradients for decoration (the border-beam conic sweep is the
one exception), no glassmorphism, no purple/blue "AI" palette, no drop
shadows except soft editorial lift on hover. Red is an accent, never a
background field except the fail pill and hover states.

## Type

- **Display:** Fraunces (self-hosted woff2, `assets/fonts/`), weight
  300–500, tight letter-spacing (`-0.025em`), italic for emphasis words.
- **Text/UI:** Inter (self-hosted), 15–16px body, 1.6–1.75 line-height.
- **Mono:** system mono stack for code, specimen and inputs.
- **Kickers:** 10.5–11px, weight 600, `letter-spacing: .3em`, uppercase.
- Headlines use `text-wrap: balance`; paragraphs `text-wrap: pretty`.
- Fonts are self-hosted on purpose: no font CDN, works offline.

## Layout

- Fixed top nav (72px) with numbered uppercase items and a red rule
  underline; cover view hides the app topbar.
- Page padding `--pad: clamp(20px, 5vw, 72px)`; content max 1560px,
  hero max 1680px.
- Sections breathe: 120px vertical padding, hairline rules, numbered
  rows instead of card grids for the feature list.
- **Bento showcase** ("Anatomy of a mark"): 12-column grid, specimen
  tile spans 7×2, ink score tile and editor tile span 5, quote spans 7.
  Collapses to a single column under 1020px. Tiles are square-cornered
  paper with hairline borders — editorial, not app-store rounded.
- Tables: uppercase micro-headers, 2px ink rule under the header,
  hairline row dividers, hover wash.

## Motion

Motion is enhancement only; content is fully usable without it.

- **Library:** Anime.js 3.2.2 via jsDelivr CDN, loaded before
  `assets/js/motion.js`. This is the one CDN dependency, accepted
  because `motion.js` checks for `window.anime` and falls back to
  IntersectionObserver + CSS transitions if the CDN is blocked,
  offline, or removed. Analysis code never depends on it.
- **Animated text:** masthead letters stagger up (42ms apart);
  hero headline lines rise inside overflow masks (130ms stagger).
  Headline keeps an `aria-label`; masthead is `aria-hidden`.
- **Reveals:** `.reveal` elements fade/rise 36px over 900ms with
  `cubic-bezier(.22,1,.36,1)`; children of `[data-stagger]`
  (the bento) stagger 95ms. The 100-point mark counts up once.
- **Spring:** magnetic buttons pull toward the cursor and spring back
  with Anime.js `spring(1, 90, 13, 0)` (CSS ease fallback).
- **Border beam:** a subtle red conic sweep travels the border of the
  hero image, the specimen tile and the verdict panel (7s linear,
  `@property --beam-angle`, masked to a 1.5px ring). Browsers without
  `@property` simply keep the static hairline.
- **Marquee:** ink band, serif items, red dot separators, pauses on
  hover.
- **Reduced motion:** `prefers-reduced-motion` disables Anime.js,
  parallax, magnetic pull, marquee/beam/peep animation, and forces
  reveals visible. Nothing is ever hidden waiting for JavaScript:
  initial hidden states are set by the animation itself, not CSS,
  except `.reveal` which the no-JS/reduced path forces visible.

## Components

- Buttons: pill, uppercase micro-type; ink primary (red on hover),
  outline secondary, ghost tertiary. Magnetic on fine pointers.
- Score ring: double-ruled circle, huge Fraunces numeral, red only
  when the score is bad.
- Pills: pass = ink fill, warn/info = taupe outline, fail/error = red.
- Proof preview: red rules draw under headings, "Proof marked" stamp
  rotates in — the red pencil, refined.
- Footer: black "classifieds" with giant masthead, share links and
  house rules.

## Imagery & credits

- Photography: Unsplash, served locally from `assets/img/`, credited
  in captions; grayscale + sepia treatment to sit on ivory.
- Editor figure: original line illustration drawn for DocsDoctor in
  the hand-drawn spirit of Open Peeps (CC0, openpeeps.com) and unDraw
  (undraw.co); no third-party artwork is copied, and the credit line
  ships on the page under the figure.
- Icons: inline SVG only; favicon is a data-URI serif "D" + red dot.

## Accessibility

- Skip link, visible red `:focus-visible` outline, semantic landmarks,
  table captions, `aria-label`s on animated/split text, status roles
  on toasts and counters, 44px touch targets in mobile nav.
- Contrast: body ink on ivory; red text uses `--red-dark` where it
  carries meaning at small sizes.

## Do / Don't

- Do: hairlines, numbers, italics, one red note per view, honest copy.
- Don't: gradients, glass, rounded card grids, emoji icons, stock
  "AI sparkle" decoration, fake stats, or copying a reference site's
  layout/assets. Patterns may inspire; execution stays original.
