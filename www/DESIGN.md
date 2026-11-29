# The Gridline website's design authority

**Status: binding.** Every page, layout, component and stylesheet under `www/src` draws its type,
spacing, radius, colour, elevation and motion values from this document. A value that is not here is
not permitted, and `www/src/lib/designScale.test.ts` fails the site suite when a page writes one,
naming the value and its `file:line`. Adding a legitimate new value means editing this file — that is
the whole point, and it is occasionally irritating.

The check reads the declarations below; it does not keep its own copy of them. Nothing in the test or
in `designScale.ts` knows what the type scale is.

## Overview

The site is one dark-first theme with a light theme layered over it, built from Tailwind v4 utilities,
a handful of component classes in `Layout.astro`, and a small set of CSS custom properties in
`global.css`. It describes a desktop application, so it borrows that application's restraint: a
neutral surface, one blue accent, one amber highlight, three typefaces, flat depth that lifts only on
hover.

Four rules follow from that:

1. **Every value comes from this document.** A spacing step, a size, a radius, a colour, a shadow and
   a duration are all declared here. Utilities that write a scale value (`p-6`, `text-sm`,
   `rounded-xl`) are as legitimate as the plan CSS (`padding: 1.5rem`) — the check judges the value,
   not the syntax.
2. **Colour is a token, never a literal.** The only place a hex value or an `rgba()` appears is the
   colour declaration below, which the stylesheet copies into `:root` (dark) and `html.light` (light).
   Everything else writes `var(--token)`. That is what makes switching theme change exactly the values
   this document declares.
3. **Nothing is hidden waiting to be revealed.** The base state of every element is its visible state;
   motion may only transition something already on screen. A visitor whose script fails sees the page.
4. **The markup names the scale; plan CSS resolves by value.** Utilities write a declared step
   (`p-6`, `text-sm`, `rounded-xl`), so an arbitrary utility (`p-[18px]`, `text-[13px]`,
   `rounded-[10px]`) is a defect even when the pixels happen to equal a declared step — restating the
   scale in brackets is exactly how the same "small label" ended up 11px here and 12px there. CSS
   declarations have no step names, so `padding: 1.5rem` is judged by value against the spacing grid,
   and it is legitimate for a component class to write one.

### What this check governs

Site source under `www/`: every page, layout, component, data module and stylesheet in `www/src`, plus
the first-party script in `www/public`. Third-party vendored bundles in `www/public/vendor/` are not
site design and are not read.

Three paths are exempt, and stay exempt only by being declared here — an exemption whose glob matches no
file fails the suite, so it cannot quietly grow. They are deliberately narrow: the Demo Replica's own
chrome, and the token layer it is written in, belong to the application, while the Guided Tour's chrome
around it — the one description of the stop on screen, the dots that pick a stop and the pause control —
is page furniture and lives in `src/components/tour/**`, where this document governs it. The replica's
token layer is the second entry for the same reason: it carries the application's `@theme` values, not
the site's. The third is the themes-and-accents showcase's palette: ten accent presets and two theme
palettes are the application's own colours, painted into one picture of an app window (the demo's
`users` table, rendered twice — once per palette — and divided by a slanted edge), so they are declared
and painted in one bounded stylesheet while the showcase's layout, spacing, the slant and the picker's
states stay here, in the site's tokens.

```json design-scale
{
  "scale": "scope",
  "exempt": [
    {
      "glob": "src/components/hero/**",
      "reason": "The Demo Replica — the application window, its panels and the parts they share — is a port of the desktop app's own markup: it carries the app's token set (canvas/surface/surface-raised/border/text/text-muted/accent) and its type stack (Space Mono headings, Outfit body, no Literata), and reproduces the app's chrome down to its 9px/10px/11px labels, its row heights and its own selection state. Its authority is the desktop app: the replica is judged by whether it looks like the software, not by whether it looks like the website. It is not site chrome, and it does not cover the Guided Tour's own chrome: the stop's description, the stop-picking dots and the pause control are page furniture, so they live in src/components/tour/** and this document governs them."
    },
    {
      "glob": "src/styles/replica.css",
      "reason": "The Demo Replica's token layer: the desktop application's own `@theme` — its palette (--color-canvas, --color-surface, --color-surface-raised, --color-border, --color-border-hover, --color-text, --color-text-muted, --color-accent and its hover/muted shades), its type stack and its two animations — declared under the app's names so `www/src/components/hero/**` can be written in the class names the app writes (`bg-canvas`, `border-border`, `text-text-muted`, `font-heading`) and render the app's values rather than the website's, with nothing substituted. Its authority is desktop/src/index.css, not this document — and the app's values must not be restated as site scale, which is exactly why they live in a stylesheet of their own instead of in the site's @theme block. It declares no site token, and no site source outside the replica's own subtree reads any of its utilities. Two values are the app's but raised, and only where the app's own value fails WCAG AA for text the replica asks a visitor to read: --color-accent-muted (the accent as text — the app's own token for it, which the app derives rather than paints from the fill) and --color-editor-line-number (the editor's line numbers, #949499 in dark against the app's #5b5b5e, which is 2.92:1). Both are measured from this file by src/lib/textContrast.ts's replica table, and every value the app paints as a shape is untouched — see Text is held to WCAG AA. It also declares the replica's *light* palette: under `html.light`, scoped to `.replica-theme` (the marker every replica instance carries — the hero's window and the six timeline cards, so no site component can inherit a re-valued step), it re-values the seven literal Tailwind steps the app's markup paints (`--color-amber-300`, `--color-amber-400`, `--color-blue-400`, `--color-emerald-400`, `--color-purple-400`, `--color-red-400`, `--color-red-500`) and re-expresses the three translucent `--color-text-muted` steps. Those are the application's colours judged against the application's own light surfaces, and www/src/lib/replica-theme.test.ts holds the AA arithmetic."
    },
    {
      "glob": "src/styles/app-preview.css",
      "reason": "The themes-and-accents showcase's palette: the desktop application's ten accent presets (in AccentPicker.tsx's order) and its two theme palettes (desktop/src/index.css's @theme and :root.light), declared under names of their own (--accent-1 to --accent-10, --app-*...) and painted by src/components/sections/ThemeShowcase.astro into one picture of an app window: the demo's users table, rendered twice and divided by a slanted edge. Its authority is the application. The request was to show the themes and accents the app actually ships, and the window is drawn with the app's own values (canvas, surface, raised, border, text, muted, accent), so judging those values against the website's scale would make the picture wrong. The exemption is the palette only, and it covers what the file paints with: background colours, text colours, and the colour of the grid's hairline, whose width and style come from the component's own utilities. Everything else is site chrome and stays under this document: layout, spacing, radii, the slant's clip-path, the picker's checked and focus states, and the caption, all in the component and in global.css. The file declares no site token, writes no dimension, every selector it writes is scoped to .app-palette or .app-mock, and src/lib/theme-showcase.test.ts fails if it grows a value the application does not declare or a property that is not paint."
    }
  ]
}
```

### What this check does not police

The check can only see values it can read: utility classes, `classList` calls, and CSS declarations in
`global.css` and in `<style>` blocks. It deliberately does not judge:

- **Structure and taste.** Whether the page is good, whether a section earns its space, whether the
  hierarchy reads. A review does that.
- **Non-scale vocabulary.** Layout (`flex`, `grid`, `items-center`), breakpoints (`md:`, `lg:`), aspect
  ratios (`aspect-[16/9]`), grid templates, `z-index`, opacity and font weight are not dimensions of
  the Declared Scale. They are allowed to be arbitrary where they are arbitrary by nature.
- **CSS semantics that are not design choices.** Percentages, viewport units, `auto`, `full`,
  `screen`, `min-content`, `fit-content` and `calc()` are not scale values — and neither are the token
  references `var(--…)`, which the check verifies name a property this document declares.
- **Documented copy.** Prose is not read, so the do's and don'ts below are written acceptance items,
  not machine checks.

## Colour

The palette is deliberately small: one neutral ramp expressed through translucent surfaces, three
text weights, one blue for interaction, one amber for emphasis. Dark is the primary theme; light is a
secondary treatment of the same roles, which is why both themes declare exactly the same property
names — switching theme may change a value, never introduce one.

| Role | Dark | Light | Used for |
| :--- | :--- | :--- | :--- |
| `--bg` | `#0a0a0a` | `#fafafa` | The page surface, and the browser chrome colour |
| `--canvas` | as `--bg` | as `--bg` | The application canvas the replica draws on |
| `--surface` | white 4% | black 3% | Quiet panels, cards, the navigation bar a visitor without a script is served |
| `--surface-elevated` | white 7% | black 6% | Hover state of a surface |
| `--surface-raised` | white 7% | black 6% | The replica's raised rows and menus |
| `--border` | white 10% | black 10% | Every hairline |
| `--text` | white 90% | `#171717` | Body copy and headings |
| `--text-muted` | white 55% | `#5f5f5f` | Secondary copy, labels, captions |
| `--text-subtle` | white 48% | black 57% | Tertiary copy: the tour's figcaption, the themes note, the replica's panel-loading placeholder — and decorative dashes and separators |
| `--primary` | `#3b82f6` | `#2563eb` | Links, focus, the emphasised action |
| `--primary-hover` | `#60a5fa` | `#1d4ed8` | Its hover state |
| `--on-primary` | `#ffffff` | `#ffffff` | Text on a filled primary surface |
| `--primary-fill` | `#2563eb` | `#2563eb` | The fill of a primary **button** — the one filled control |
| `--primary-fill-hover` | `#1d4ed8` | `#1d4ed8` | That fill's hover step |
| `--accent` | `#f59e0b` | `#92400e` | The accent **as text**: section eyebrows, the download card's machine label, its build switches, key words, the replica rail's active item, link hover |
| `--accent-decoration` | `#f59e0b` | `#d97706` | The accent **as a shape**: the tour's progress dot, the replica rail's focus ring — never text, never held to the text floor |
| `--accent-hover` | `#fbbf24` | `#b45309` | The decoration's hover step |
| `--popover-bg` | `#18181b` | `#ffffff` | Opaque popover surface |
| `--popover-border` | white 12% | black 10% | Its hairline |

Two colour words are permitted without a token because CSS gives them meaning rather than a value:
`transparent` and `currentColor`. Everything else — including `white` — is a token.

Translucent effects (selection, glow) are derived from a token with `color-mix`, so the accent stays
one value: `::selection` is `color-mix(in srgb, var(--primary) 30%, transparent)`.

The accent is declared twice on purpose — `--accent` for text, `--accent-decoration` for shapes — and
the two values differ only in the light theme, where the text value had to move for AA. See *Text is
held to WCAG AA* below for the measurements and the reasoning.

### Text is held to WCAG AA, and measured

Every text weight must clear **4.5:1** (AA, normal text) on every surface this site paints text on —
`--canvas`, `--surface`, `--surface-elevated` on the canvas (the promoted download card's own
surface), and `--popover-bg` — in **both** themes. That includes the accent, which is text: the
section eyebrows, the download card's machine label and its build switches. `src/lib/textContrast.test.ts`
computes those ratios from the tokens as `global.css` declares them (it
reads the stylesheet and the declaration below; it carries no copy of either) and fails under the
floor, naming the theme, the token, its value, the surface, the rendered colour and the ratio.

Two further families are held to the same floor, and each is a declared table rather than another row
of the site's, because neither is the site's page text: a **filled control's label**
(`CONTROL_LABELS` — the label against the fill it sits on, hover state included) and the **Demo
Replica's text** (`REPLICA_TEXT_TIERS` on `REPLICA_TEXT_SURFACES` — the application's tokens on the
application's own surfaces, read from `src/styles/replica.css`). Both are measured by the same
`src/lib/textContrast.test.ts`, from the tables in `src/lib/textContrast.ts`.

A weight must also keep its distance from the next: `--text` > `--text-muted` > `--text-subtle`, at
least `0.25` ratio points apart on every surface. Reaching AA is exactly the change that can flatten
three weights into two — or invert them — so the gap is part of the rule, not a matter of taste.

What that produced, and why the values are what they are:

- `--text-subtle` shipped at 35%, which is a decoration weight: it measured 3.14:1 on the dark canvas
  and 2.43:1 on the light one, while the site paints the tour's figcaption, the themes note and the
  replica's panel-loading placeholder with it. It is now 48% (dark, 4.99–4.88:1 across the surfaces)
  and 57% (light, 5.07–4.89:1).
- **The light theme is the tighter one, and it is the one a dark-first site forgets.** A translucent
  black costs more contrast than a translucent white, so the same alpha is roughly a point weaker in
  light. Its secondary weight was the second failure: `#737373` measured 4.54:1 on the canvas but
  4.25:1 on a quiet surface and 3.98:1 on an elevated one, which are surfaces that carry real
  secondary copy. It is now `#5f5f5f` (6.12:1 / 5.73:1 / 5.36:1) — and it had to move together with
  `--text-subtle`: an AA floor on the tertiary weight (4.66:1 on that card) sits *above* `#737373`'s
  4.25:1 there, so leaving the secondary weight alone would have inverted the hierarchy — the
  "subtle" caption reading darker than the "muted" paragraph beside it.
- The light theme has no room for a third weight that is *both* AA and clearly weaker than the
  second **while its secondary weight stays where it is**. The budget there is about one ratio point,
  and the step this fix leaves is the site's tightest: `--text-muted` → `--text-subtle` measures
  1.05 / 0.75 / 0.47 / 1.26 points (canvas / quiet surface / elevated surface / popover) against
  dark's 1.28 / 1.19 / 1.11 / 1.15, which in rendered levels is 13 and 17 out of 255 on the canvas,
  and 9 and 16 on a quiet surface. The direction is right — the tertiary weight is weaker, never
  darker than the secondary, at either theme — and it clears the `0.25` floor everywhere, but on a
  light quiet surface 9 levels is at the edge of what a reader sees as two weights. A redesign that
  wants a quieter tertiary weight in light has to lower the floor's surface or move both weights
  together; it cannot quietly dim the token back, because the check measures it.
- **The accent is text too, and it was the worst failure on the page.** `--accent` paints the 12px
  section eyebrows, the promoted download card's 12px `FOR THIS MACHINE · MACOS · AARCH64` label, the
  14px `Apple Silicon / Intel / .deb / .rpm / AppImage` switches — the controls a visitor picks a
  download with — the replica rail's active destination and the links' hover colour. The light
  theme's `#d97706` (amber-600) measured **3.05:1** on the canvas, **2.86:1** on a quiet surface,
  **2.67:1** on the promoted card and 3.19:1 on a popover: under AA everywhere, and missed by a check
  that only measured the grey weights. Only the 96px `gui` in the hero passed, on the
  large-text allowance. `#b45309` (amber-700) is still short on that card (4.21:1), so the light
  theme's **text** accent is `#92400e` (amber-800): 6.79 / 6.36 / 5.95 / 7.09:1. The dark theme's
  `#f59e0b` needed no change (9.22 / 8.59 / 8.01 / 8.25:1).
- **Reaching AA for text does not restyle the brand, so the accent is two tokens.** `--accent` is the
  accent **as text** — the value above, the one the eyebrows and switches are painted with — and
  `--accent-decoration` is the accent **as a shape**: the tour's progress dot, the replica rail's
  focus ring. The decoration is unchanged in both themes (`#f59e0b` dark, `#d97706` light) and is
  deliberately **not** measured here: a fill, a border and a ring are not letters, and WCAG's 3:1
  non-text rule is a different question with a different answer. The split exists so that raising the
  text to AA can never quietly repaint the brand — a single token could not do both, because the
  value a 12px label needs (5.95:1) is a different colour from the one the dot wants.
  `--accent-hover` stays the decoration's hover step.
- **The accent is measured but not ranked.** The hierarchy rule is about three weights of one grey;
  the accent is a hue beside them, not a fourth weight. Holding it `0.25` *below* `--text-subtle`
  would demand the accent be quieter than tertiary copy, which is the opposite of its job (in light it
  is 5.95:1 against tertiary's 4.89:1, and it should be), so `TextTier.ranked` marks it out of the gap
  check while the AA rule still covers it on every surface.
- **The primary action's label needs a fill of its own, not a darker `--primary`.** The one filled
  control on the page — `.primary-btn` in `Layout.astro` and the promoted card's
  `.build-offer-file` — is `--on-primary` on a blue pill. White on `--primary` (`#3b82f6`) measures
  **3.68:1**: under AA, at the 16px/500 the label is set in, and the large-text allowance does not
  rescue it (that needs 18.66px bold or 24px regular, which this label is not). The label is also the
  site's most important one. Darkening `--primary` was the other way out and is worse: it paints the
  links, the nav underline and every focus ring, so the fix would have dimmed all of them to save a
  button. The fill therefore has tokens of its own — `--primary-fill` (`#2563eb`, white on it
  **5.17:1**) and `--primary-fill-hover` (`#1d4ed8`, **6.70:1**) — and `--primary` still paints
  everything it painted before. The light theme's fill is the same two values, because its
  `--primary`/`--primary-hover` *were* already those blues: the light button does not move. The hover
  step is measured too, and it has to be: the dark theme's `--primary-hover` is *lighter* than
  `--primary` (right for a link, wrong for a fill — white on it is 2.54:1), so a filled control could
  not have borrowed it.
- **The replica paints on the application's palette, and its *text* is gated there.** `src/styles/replica.css`
  is one of the declared exemptions, so a replica panel sits on the app's own `--color-canvas` /
  `--color-surface` / `--color-surface-raised` rather than on `--canvas`, `--surface` and
  `--surface-elevated` — but a visitor reads that text, so the checker carries a second table
  (`REPLICA_TEXT_TIERS` on `REPLICA_TEXT_SURFACES`) with the same 4.5:1 rule, and reads its values from
  `replica.css` rather than from a copy. It caught two pairs that the site's own table could not see:
  the replica's 10–14px accent **labels** were painted with `--color-accent`, the app's *fill*
  (3.83:1 on the app's canvas, 3.43:1 on its surface), and the SQL editor's line numbers were the
  app's Monaco `#5b5b5e` (2.92:1). The labels now use the token the app itself uses for accent text —
  `--color-accent-muted`, which `desktop/src/index.css` derives as
  `color-mix(in srgb, var(--color-accent) 70%, white)` and which resolves to `#6692F1` (6.55 / 5.86 /
  4.93:1 in dark); the light theme's text accent is the app's accent unchanged (`#2563EB`, 4.95 /
  5.17 / 4.70:1). The line numbers are `--color-editor-line-number`: the app's `#5b5b5e` in light
  (6.48:1 there) and `#949499` in dark (6.55 / 5.87 / 4.93:1). Every accent **fill** — `bg-accent`,
  `bg-accent/10`, `ring-accent`, the key glyphs — and every border is untouched. The app's neutral
  weights are **not** in that table, and the reason is measured rather than convenient: its
  `--color-text-muted` is 4.40:1 on the app's own raised surface in the light palette, which
  `src/lib/theme-showcase.test.ts` already records as an inherited defect of the app's colours that
  must not be "fixed" by inventing a value the app does not ship. The one place a replica panel reads
  a site token is `hero/panels/PanelSlot.tsx`'s "Loading <panel>…" placeholder, which this value
  covers (4.99 / 4.93 / 4.59:1 dark, 5.07 / 5.13 / 5.00:1 light).
- **The replica's light palette re-values the app's literal colour steps, and that is a replica rule,
  not a site scale.** The app's tokens switch with `html.light`; its *literal* palette steps do not —
  `text-amber-300` for a SQL string, `text-blue-400` for a keyword, `text-emerald-400` for a type name
  and for the `Development` badge, `text-red-400` for a destructive hint are written straight into its
  markup, because the app is dark-first. On the app's light surfaces those dark-theme values measured
  1.39:1, 1.61:1, 1.86:1 and 2.53:1 — a replica that painted them on `#FAFAFA` looked like a broken
  screenshot. So `src/styles/replica.css` re-values those seven steps under `html.light` for every
  replica instance (`.replica-theme`: the hero's window and the six timeline cards — the only static
  copies the page serves), keeping each hue family and clearing AA (4.5:1) on all three of the app's
  light surfaces and on the 20% chip tints the same steps are painted over: 6.79 / 6.42 / 5.25 / 4.99:1
  against 13.68 / 7.49 / 10.21 in dark — as readable as dark, which is the point. The dark palette is
  untouched, value for value, so the hero's dark pixels do not move. The three translucent text steps
  (`/50`, `/60`, `/70` on `--color-text-muted`) are re-expressed at 70 / 80 / 95% in light, the alpha
  that reproduces their dark ratio (2.68 / 3.10 / 4.28:1 against dark's 2.71 / 3.03 / 4.26:1), because
  a translucent black loses far more contrast over a light surface than a translucent white does over
  a dark one. Both halves are arithmetic on the served stylesheet, not a table: `www/src/lib/
  replica-theme.test.ts` measures them and fails under the floors above.

```json design-scale
{
  "scale": "colour",
  "keywords": ["transparent", "currentColor", "inherit"],
  "themes": {
    "dark": {
      "--bg": "#0a0a0a",
      "--canvas": "#0a0a0a",
      "--surface": "rgba(255, 255, 255, 0.04)",
      "--surface-elevated": "rgba(255, 255, 255, 0.07)",
      "--surface-raised": "rgba(255, 255, 255, 0.07)",
      "--border": "rgba(255, 255, 255, 0.10)",
      "--text": "rgba(255, 255, 255, 0.90)",
      "--text-muted": "rgba(255, 255, 255, 0.55)",
      "--text-subtle": "rgba(255, 255, 255, 0.48)",
      "--primary": "#3b82f6",
      "--primary-hover": "#60a5fa",
      "--on-primary": "#ffffff",
      "--primary-fill": "#2563eb",
      "--primary-fill-hover": "#1d4ed8",
      "--accent": "#f59e0b",
      "--accent-decoration": "#f59e0b",
      "--accent-hover": "#fbbf24",
      "--popover-bg": "#18181b",
      "--popover-border": "rgba(255, 255, 255, 0.12)"
    },
    "light": {
      "--bg": "#fafafa",
      "--canvas": "#fafafa",
      "--surface": "rgba(0, 0, 0, 0.03)",
      "--surface-elevated": "rgba(0, 0, 0, 0.06)",
      "--surface-raised": "rgba(0, 0, 0, 0.06)",
      "--border": "rgba(0, 0, 0, 0.10)",
      "--text": "#171717",
      "--text-muted": "#5f5f5f",
      "--text-subtle": "rgba(0, 0, 0, 0.57)",
      "--primary": "#2563eb",
      "--primary-hover": "#1d4ed8",
      "--on-primary": "#ffffff",
      "--primary-fill": "#2563eb",
      "--primary-fill-hover": "#1d4ed8",
      "--accent": "#92400e",
      "--accent-decoration": "#d97706",
      "--accent-hover": "#b45309",
      "--popover-bg": "#ffffff",
      "--popover-border": "rgba(0, 0, 0, 0.10)"
    }
  }
}
```

## Typography

Three families, each with one job: **Literata** (serif) for display headings, because a database tool
that shouts is exhausting; **Outfit** (sans) for everything a reader actually reads; **Space Mono**
(mono) for labels, version strings, filenames and code. A page uses at most these three — a fourth
face is a decision that belongs in this document. Each also has a **metrically matched fallback**
(`Literata Fallback`, `Outfit Fallback`, `Space Mono Fallback`), which is the same three families
wearing each other's measurements rather than a fourth face; see *Metrically matched fallbacks* below.

The scale is Tailwind's rendering with only these steps permitted. Below `base` is for labels and
captions; `lg` and `xl` carry body copy in the hero and card headings; `3xl`–`8xl` are display. Sizes
ship with Tailwind's paired line height, so a step is one decision, not two.

Two steps are not Tailwind's and are declared in the stylesheet's `@theme` block: `leading-display`
(the 1.05 line a large heading needs) and `tracking-label` (the 0.15em letter spacing a mono eyebrow
needs to stop reading as a word). Letter spacing is a scale value: `tracking-tight` on a heading,
`tracking-label` on a label, nothing else.

```json design-scale
{
  "scale": "typography",
  "families": { "sans": "--font-sans", "serif": "--font-serif", "mono": "--font-mono" },
  "invariant": {
    "--font-serif": "\"Literata Variable\", \"Literata Fallback\", Georgia, serif",
    "--font-sans": "\"Outfit Variable\", \"Outfit Fallback\", system-ui, sans-serif",
    "--font-mono": "\"Space Mono\", \"Space Mono Fallback\", ui-monospace, monospace"
  },
  "size": {
    "xs": "0.75rem",
    "sm": "0.875rem",
    "base": "1rem",
    "lg": "1.125rem",
    "xl": "1.25rem",
    "3xl": "1.875rem",
    "4xl": "2.25rem",
    "5xl": "3rem",
    "6xl": "3.75rem",
    "7xl": "4.5rem",
    "8xl": "6rem"
  },
  "leading": { "display": "1.05", "relaxed": "1.625" },
  "tracking": { "tight": "-0.025em", "label": "0.15em" }
}
```

### Metrically matched fallbacks

The three faces arrive over the network in `@fontsource` packages whose stylesheets declare
`font-display: swap` and ship no `optional` variant, so on a slow link the web font lands after first
paint and the hero reflows when it does. Measured on a cold 4G mobile load, that swap moved the hero
**50 px** (CLS 0.091 — see [`www/e2e/reports/06-performance.md`](./e2e/reports/06-performance.md)).

Because the fix is a typography rule, it is decided here rather than in a stylesheet: **each family
carries a fallback face that wears the web font's measurements**, and its stack names that face
directly after the web font. `size-adjust` scales the local font until its advance widths average
the same as the web font's, and the metric overrides put its baseline where the web font's baseline
sits, so a line breaks at the same word before and after the swap and nothing moves.

The descriptors below are measurements of the two files taken in the page at 100 px, and the
stylesheet copies them into its `@font-face` rules verbatim — `designScale.test.ts` fails if the two
disagree, and fails on an `@font-face` this document does not declare.

The consequences, stated rather than hidden:

- **The fallback is the local font named below.** With `Outfit Fallback` in the sans stack, body copy
  renders in Arial (not the platform UI font) for the moment before Outfit arrives, and a glyph the
  web fonts' latin subset does not cover (the `→` in a download filename) renders in the fallback face
  even after the swap. That is the price of a metric the site can predict; the alternative is an
  OS-dependent fallback whose reflow cannot be tuned at all. Checked, not assumed: `⌘↵` still comes
  from the system font through `system-ui`, and the `→` is Courier New's own glyph, not a missing
  one.
- **A browser that does not understand the descriptors loses only the match.** `size-adjust` and the
  metric overrides are CSS Fonts level 4/5; where one is unsupported it is ignored, so the face is the
  plain local font — the behaviour the site had before. The typography is never wrong, only less steady
  on the way in.
- **The metric match removes the reflow, not the swap.** The faces still change, so a run of text can
  move by a fraction of a pixel when its advance widths change — measured 0.000005 at 390 px and
  0.0008 at 1440 px on a cold 4G load, against 0.091 and 0.0034 before. Removing even that would mean
  `font-display: optional`, i.e. not applying the declared display face at all on a slow connection,
  which this document does not accept.

```json design-scale
{
  "scale": "font-fallbacks",
  "fallbacks": {
    "Literata Fallback": {
      "for": "Literata Variable",
      "local": ["Georgia", "Times New Roman"],
      "metrics": {
        "size-adjust": "105.66%",
        "ascent-override": "111.68%",
        "descent-override": "29.34%",
        "line-gap-override": "0%"
      }
    },
    "Outfit Fallback": {
      "for": "Outfit Variable",
      "local": ["Arial", "Helvetica", "Liberation Sans"],
      "metrics": {
        "size-adjust": "98.15%",
        "ascent-override": "101.88%",
        "descent-override": "26.49%",
        "line-gap-override": "0%"
      }
    },
    "Space Mono Fallback": {
      "for": "Space Mono",
      "local": ["Courier New", "Liberation Mono"],
      "metrics": {
        "size-adjust": "101.98%",
        "ascent-override": "109.82%",
        "descent-override": "35.3%",
        "line-gap-override": "0%"
      }
    }
  }
}
```

## Layout

Spacing is a 0.25rem grid, and only these steps exist. They cover the site's whole rhythm: `2`–`5`
inside a component, `6`–`10` between components, `12`–`20` between blocks, `28`–`44` between sections.
A section is `py-20 md:py-28`; a page gutter is `px-6`; a card is `p-6`.

Measure is declared separately because a prose column is a decision, not a spacing step: `measure`
(50rem / 800px) is the reading column used by the FAQ, the open-source block and the changelog, and
the `container` steps cover everything else. Nothing on the page is wider than `7xl` (80rem).

Breakpoints are Tailwind's (`md` = 48rem, `lg` = 64rem) and are not enumerated here as a scale: they
are media-query vocabulary, not values a designer picks per component.

```json design-scale
{
  "scale": "spacing",
  "unit": "0.25rem",
  "steps": {
    "0": "0rem",
    "0.5": "0.125rem",
    "1": "0.25rem",
    "2": "0.5rem",
    "2.5": "0.625rem",
    "3": "0.75rem",
    "4": "1rem",
    "5": "1.25rem",
    "6": "1.5rem",
    "7": "1.75rem",
    "8": "2rem",
    "10": "2.5rem",
    "12": "3rem",
    "14": "3.5rem",
    "16": "4rem",
    "20": "5rem",
    "28": "7rem",
    "32": "8rem",
    "44": "11rem"
  }
}
```

A negative offset (a hover that moves 2px, an underline that sits 2px below its word) is the negative
of a declared step, not a new value. A hairline is a stroke width, below, not a spacing step.

```json design-scale
{
  "scale": "measure",
  "steps": {
    "measure": "50rem",
    "sm": "24rem",
    "md": "28rem",
    "xl": "36rem",
    "2xl": "42rem",
    "3xl": "48rem",
    "4xl": "56rem",
    "6xl": "72rem",
    "7xl": "80rem"
  }
}
```

## Elevation and depth

There are two depths on this site and no more. **Flat** is the default: a translucent surface and a
1px border do the work, which is why the page reads as one plane rather than a pile of cards.
**Lifted** is a single declared shadow, used only on the primary action's hover — a coloured glow that
says "this one is the way in".

Glass is not a theme. A blurred, translucent panel would only ever be allowed where something scrolls
behind it, never as the default treatment of every block: a page of glass cards is unreadable and dates
instantly. The navigation bar is the one place that could qualify and does not use it — the scrolled bar
is opaque, because glass is legible only while its blur renders.

A shadow is a token, never a literal: `box-shadow: var(--shadow-lift)`. It is derived from the accent
with `color-mix`, so a change to the accent changes the glow.

Behind everything sits the **Background Field**: a decorative canvas of drifting particles. It carries
no information and is not elevation, so it has no token — but it has rules, because decoration that
competes with text is a contrast defect with a pleasant name.

- **It is dots, and nothing else.** A particle field, not a node graph: no connecting lines, no edges,
  no points joined by anything. Lines between dots read as a network diagram behind the copy, which is
  a different (and busier) thing than a quiet field of drifting marks. The field seeds 56 particles and
  draws all of them in one fill; they drift one declared spacing step per `cinematic`.
- It is mounted at `z-index: -1` in the root stacking context, so it lives *under* the content plane
  and can never be painted over a glyph.
- It draws `--text-muted` — never a colour literal, never `--primary` or `--accent` — at a peak alpha
  of at most `0.3`. In the dark theme that token is already translucent, so the brightest patch behind
  body copy is under a fifth of opaque white over the page background, and body copy still clears
  10:1, where AA asks for 4.5:1. A shadow may glow; a word's background may not.
- **Light is the same field drawn quieter, not a different field.** The composition — particle count,
  geometry, pointer influence — is one decision for both themes. A dark mark on `#fafafa` costs more
  contrast than a light mark on `#0a0a0a`, so the light theme's ink is weaker (`0.2` instead of `0.3`)
  and that is the only value that differs: about 13:1 under body copy at worst. The other option on the
  table was no field at all in light mode, and it was rejected: half the visitors would get a dead
  surface to avoid a contrast risk that the lower alpha already removes.
- **The pointer is what makes the surface alive.** Particles ease away from the cursor within a
  declared radius and settle back on their own — a lean, never a chase, and never a reason to raise the
  alpha.
- It is the only thing on the site that loops, and it invents no durations: `cinematic` is how long one
  drift step takes and `base` is how fast pointer influence decays. It stops when it is off screen or
  the tab is hidden, and under `prefers-reduced-motion` it is one static frame with no loop at all.

```json design-scale
{
  "scale": "elevation",
  "tokens": {
    "--shadow-lift": "0 10px 30px -10px color-mix(in srgb, var(--primary) 40%, transparent)"
  },
  "keywords": ["none"]
}
```

## Motion

Motion is CSS. The site animates opacity, transform, colour and shadow only — never layout, never a
height that forces a reflow of the page, never anything that gates visibility (see the overview).

Durations come from this set: `stagger` for the beat between the items of one entrance, `quick` for a
hover, `base` for a state change, `reveal`–`scene` for an entrance, `cinematic` for the Background
Field's drift step. Nothing loops except that field, which stops when it is off-screen; no part of the
page is a scroll-driven sequence, because the one that existed (the pinned feature timeline) is a grid
now. Under `prefers-reduced-motion` every duration here collapses to `instant`; the reduced-motion path
is the base state, not a special case.

`dwell` is the set's one non-CSS duration, and it is here because it is a duration the visitor
experiences rather than an implementation detail of a script. It is how long one Guided Tour stop stays
up before the tour walks to the next one: long enough to read the stop's one-sentence description and
try one thing in the replica, short enough that a visitor who does nothing at all still sees more than
the stop the page opened on. It is a dwell, not a transition — nothing moves, the stop changes — so
`prefers-reduced-motion` does not shorten it, it removes the walk entirely: a visitor who asked for
less motion drives the tour with the dots.

```json design-scale
{
  "scale": "motion",
  "durations": {
    "instant": "0ms",
    "stagger": "100ms",
    "fast": "150ms",
    "quick": "200ms",
    "base": "300ms",
    "moderate": "400ms",
    "reveal": "500ms",
    "scene": "700ms",
    "cinematic": "1000ms",
    "dwell": "8000ms"
  },
  "easings": {
    "standard": "ease",
    "linear": "linear",
    "decelerate": "cubic-bezier(0.16, 1, 0.3, 1)"
  }
}
```

## Shapes

Radii are large and few: `xl` for anything that holds content (a card, a FAQ row), `2xl` for a large
panel, `full` for a pill — buttons and the icon button in the navigation are fully round, and that is
the only place `full` is used. There is no `rounded-sm` on this site: small radii read as accidental at
this scale, and a 10px radius is the exact defect this document exists to prevent.

Hairlines are one stroke width. `1px` is the only border the site draws, in the stylesheet and through
Tailwind's `border` utility alike.

```json design-scale
{
  "scale": "radius",
  "steps": { "xl": "0.75rem", "2xl": "1rem", "full": "9999px" }
}
```

```json design-scale
{
  "scale": "stroke",
  "widths": { "hairline": "1px" }
}
```

## Components

Components are compositions of the values above, not new values. A component class may set layout,
colour and its own spacing steps — and nothing that is not declared.

- **Primary action** (`.primary-btn`): a pill, `--primary` fill, `--on-primary` text, `gap` step 2,
  padding step 3 / step 6, and the lifted shadow on hover. One per screen; the page's way in.
- **Secondary action** (`.ghost-btn`): the same geometry, a hairline border, `--surface` on hover.
  Used for the alternative — GitHub, Ko-fi, "Changelog".
- **Surface** (`.glass-card`, `.feature-card`): `--surface`, hairline, radius `xl`, padding step 6
  (step 5 for the denser feature card). Hover raises the surface, it does not scale the box.
- **Timeline step** (`.timeline-step`): a Surface holding one panel of the feature timeline — radius
  `xl`, padding step 6, the replica inset on `--canvas` at the same radius. The steps are an ordered
  list laid out as a grid: two columns from `md` up, one below it, `gap` step 8. No step is pinned,
  sticky, or taller than its content, so the walk is read at a glance rather than scrolled through.
- **Build Offer** (`.build-offer`): one row in a platform's list — mono `xs` / `tracking-label` label,
  a `base` semibold title, one `sm` line naming the machine and what to do with the file, and the file
  name in mono `xs` — separated from the next row by a hairline rather than boxed, so a platform reads
  as a list and not as a grid of equals. The served markup never promotes anything: with scripts
  blocked, or for a visitor the browser cannot identify, every build is a row of equal weight. The one
  offer a visitor's Detected Build names is then **promoted** into the page's single card — its
  platform group moves to the top of the column, the offer moves to the top of its platform's list, and
  the same markup is set as a `--surface-elevated` panel with a `--primary` hairline, radius `2xl`,
  padding step 6 (step 8 from `md`), the `--shadow-lift` shadow, a serif `3xl`/`4xl` title, the file
  name as a `--primary` / `--on-primary` pill, and a mono `xs` / `tracking-label` / `--accent` marker.
  Both moves are **DOM moves**, never CSS `order`, so the reading order and the focus order are the
  visual order; and nothing is hidden, because the alternatives stay exactly where they were as rows,
  one click each.
- **Build Offer switch** (`.build-offer-switch`): the one control that promotes another build of the
  same platform — the two Mac chips by name, the three Linux packages by format (`.deb` / `.rpm` /
  `AppImage`), never a promoted row's long title. Its choices are ordinary in-page links to the rows
  they name, so they work with scripts blocked; the one in force carries `aria-current` and `--accent`.
  It is read after the builds it switches between.
- **Themed app window** (`.app-mock--split`): the themes showcase's one picture — a bordered surface at
  radius `xl` on the site's `--border`, holding the demo's `users` table in the desktop application's
  grid geometry (mono `xs` cells, padding step 3 / step 2, 1px hairlines, a twelve-column grid whose
  spans are the app's proportions rather than fixed widths). The same markup is rendered twice: the dark
  copy in flow, the light copy laid over it with `position: absolute` and clipped by a **`clip-path`
  polygon** whose boundary leans 12% of the container's width across its height (24% below `md`, where
  the same fraction would read as a near-vertical seam). Duplicates are the point: one view cannot be
  two palettes at once, and identical markup is what keeps the halves from drifting apart. Its palette
  is the declared exemption in `src/styles/app-preview.css`; its geometry, the slant and the caption are
  site chrome, so they live in `global.css` and in the component, written from the tokens above.
  Everything inside the picture is `aria-hidden`, and the `figcaption` names the two halves (`Dark`,
  `Light`) and says what the boundary is (`System`), so the picture is described rather than read out.
  Below `md` the email column is dropped (`hidden`, returning at `md`) and cells truncate: a table is
  fitted by showing fewer columns, never by scrolling the picture sideways.
- **FAQ row** (`.faq-item`): `--surface`, hairline, radius `xl`; the summary is padding step 4 / step 5,
  the body step 6. The chevron turns with the `base` duration.
- **Navigation link** (`.nav-link`): `--text-muted`, `--text` on hover, and a 1px accent underline that
  grows with `base`. No pill, no background.
- **Navigation bar** (`#nav`): **no surface at rest** — the hero runs behind the fixed bar edge to edge,
  and the bar is chrome over the page rather than a panel above it. Once the page has moved, `landing.js`
  adds `is-scrolled`, which is the opaque bar: `--bg` with the `--surface-elevated` tint over it and the
  hairline. The tint alone would be a translucent bar, legible only by grace of whatever is behind it, so
  the opaque `--bg` is part of that state. It is not a translucent blur: glass is legible only while its
  blur renders, and an engine without `backdrop-filter` would fall back to a see-through bar over the
  page's copy. **A visitor without a script is served the surface unconditionally** (`<noscript>` in
  `chrome/SiteNav.astro`, `--bg` with the `--surface` tint): observing the scroll is what a script is for,
  so without one the transparent rest state would be the bar's only state and the copy would print
  through the wordmark and the four links. Legibility may not depend on a script; a look may.
- **Body link** (`BODY_LINK_CLASS`, shared by `/roadmap` and `/changelog`): `--primary`, `--primary-hover`
  on hover, and an underline. The underline is load-bearing rather than decorative — a link inside
  `--text-muted` prose is otherwise the same grey as the sentence around it, and WCAG 1.4.1 does not let
  colour alone carry the meaning.
- **Labels**: mono, `xs`, `tracking-label`, `--accent` when it names a section and `--text-muted` when
  it names a value. A label is not a badge: no border, no background, no radius.

## Do's and don'ts

The following are written acceptance items, not machine checks. They are the findings of the catalog
of interface anti-patterns this overhaul follows, applied to this site.

**Do**

- Do let one value do one job. If two things look the same, they use the same token; if they look
  different, the difference is a declared step, not a pixel.
- Do reach for `var(--token)` before a literal. A colour, shadow or duration that is written by hand
  is drift waiting to happen.
- Do keep the page readable with scripts blocked: the base state is the visible state, and animation is
  applied to content that is already on screen.
- Do use the mono face for labels and values, and the serif only for display headings.
- Do keep every text weight above WCAG AA (4.5:1) on every surface it is painted on, in both themes,
  and keep a visible step between `--text`, `--text-muted` and `--text-subtle` — the ratios are in the
  Colour section, and `src/lib/textContrast.test.ts` measures them.
- Do keep decoration under the content plane. The Background Field is behind the page, a particle
  field of drifting dots drawn in `--text-muted` at a low peak alpha, and stops when nobody is looking
  at it.
- Do declare a new value here when the site genuinely needs it. This file is the cost of drift
  prevention, and it is cheap.

**Don't**

- **No identical card grids.** A row of six equal cards forces a reader to read all six to find the one
  they want, and it flattens hierarchy: emphasis is a decision, and a grid of equals refuses to make it.
  Offer one thing with its alternatives beside it. *(The "why" section still shows this; the download
  section no longer does. The feature timeline is the one grid of equal cards, and it is not a set of
  claims: its steps are numbered and read in order, which is what the grid is for.)*
- **No tiny numbered section labels where the numbering carries no order.** `01 / 02 / 03` above three
  parallel claims implies a sequence that does not exist. *(Still present on the current page.)*
- **No glass everywhere.** A translucent blurred surface behind every block destroys contrast and makes
  the page read as a mockup. Glass is for a bar with content scrolling behind it.
- **No ambient effect that competes with the words.** The Background Field may move; it may not
  brighten the surface under a paragraph, and no other element may borrow its motion.
- **No lines through the Background Field.** No node graph, no edges, no dots joined by a hairline: the
  field is particles. A joined field reads as a network diagram, which is a second subject behind copy
  that has one.
- **No badge-above-headline plus oversized headline.** A small pill, a label, and a 6xl–8xl headline
  stacked on top of each other is a template, not a design. The eyebrow earns its place only when it
  carries the section's name, and only once per section.
- **No em-dash overuse.** Prose uses one where a sentence genuinely breaks; a paragraph of them reads
  as machine-written.
- **No content stuck waiting to appear.** A rule that hides content until a script runs leaves a
  visitor with a blank page when that script fails.
- **No ad-hoc values.** `text-[13px]`, `p-[18px]`, `rounded-[10px]` and a hand-written
  `rgba(…, 0.4)` are all defects: write the declared step, or declare the value here and then write
  the step.
- **No colour literal outside the colour block.** Light and dark must resolve from the same token
  names, or switching theme will skip the values nobody wrote down.
- **No text token under 4.5:1, and no "subtle" that measures the same as "muted".** A weight that is
  unreadable is not subtle, it is unreadable; and one that matches its neighbour is not a weight, it
  is a second name for the same colour. Both are measured, not judged by eye.
