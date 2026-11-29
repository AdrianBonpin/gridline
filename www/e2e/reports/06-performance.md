# Performance budgets — measured, not assumed

Every number below is a measurement on the built site (`bun run build:www`, then
`www/dist` served as static files). The budgets come from the spec's **Performance
budgets** bullet, including its **65 KB amendment for the schema-visualizer panel**.

Verdict summary:

| Budget | Limit | Measured (worse engine) | Verdict |
| :--- | ---: | ---: | :--- |
| First-party JS at first interaction | 92,160 B | **90,882 B** (Bun) | **PASS** — 1,278 B spare |
| Largest lazily loaded panel (visualizer, amended) | 66,560 B | **63,934 B** (Bun) | **PASS** — 2,626 B spare |
| Largest lazily loaded panel, every *other* panel | 61,440 B | **4,639 B** (Bun, `TabWorkspace`) | **PASS** |
| Total first-party JS for a visitor who walks the whole tour | 204,800 B | **177,093 B** (Bun) | **PASS** — 27,707 B spare |
| LCP, mid-range phone over 4G | ≤ 2,000 ms | **1,264 ms** | **PASS** |
| CLS | ≈ 0 | **0.000005** at 390 px on a cold 4G load, **0.0008** at 1440 px, **0** warm | **PASS** — see [CLS](#cls-is-now-0-on-a-cold-mobile-load) |

---

## 1. JavaScript payload

**The gzip engine is part of the number.** Node's zlib returns ~1 % less than Bun's
on identical bytes, and this run's own history has a false green caused by exactly
that: 91,406 B (Node) vs 92,304 B (Bun) on the same initial graph, one inside the
90 KB budget and one outside it. So both engines are measured out of process, by the
same call the assertions make, and **the worse of the two is the number reported**.

Authority: `www/src/lib/panel-payload.test.ts` (which asserts these, per engine, on
the built artifact) and its reporter `www/scripts/measure-payload.ts`. Reproduce
with:

```bash
bun run build:www            # from the repository root
cd www && bun scripts/measure-payload.ts
```

| `www/dist` (gzip) | Node v26.7.0 | **Bun 1.4.0** | Budget | Verdict |
| :--- | ---: | ---: | ---: | :--- |
| **First-party JS at first interaction** (`/`, 13 files) | 90,074 B | **90,882 B** | 92,160 B | **PASS** |
| Deferrable chunks (every panel and part, 12 files) | 85,323 B | **86,211 B** | — | — |
| Largest lazily loaded panel other than the visualizer (`TabWorkspace`) | 4,620 B | **4,639 B** | 61,440 B | **PASS** |
| Visualizer panel graph (shell + diagram) | 63,222 B | **63,934 B** | 66,560 B *(amended)* | **PASS** |
| — the diagram's own chunk (`SchemaDiagram.*.js`) | 62,315 B | **63,030 B** | 66,560 B *(amended)* | **PASS** |
| **Whole tour** (initial + every deferrable chunk, 25 files) | 175,397 B | **177,093 B** | 204,800 B | **PASS** |
| The canvas's stylesheet (CSS, not JS; listed for completeness) | 2,562 B | 2,576 B | not JS | — |

Notes that make the PASSes mean what they say:

- The **only** eager panel is the one the tour opens on (`Home`); the other six are
  separate chunks fetched when their stop is first shown, none reachable statically
  from the initial graph, and none named by a `modulepreload`/`preload` hint. That
  is asserted, not eyeballed.
- The visualizer's 63,934 B is inside its **65 KB (66,560 B) amended ceiling** — the
  amendment the user approved for that one panel because `@xyflow/react` ships as a
  single pre-bundled module that does not tree-shake ([ADR 0007](../../../docs/adr/0007-visualizer-panel-budget.md)).
  It is 2,494 B over the *general* 60 KB per-panel rule and 2,626 B under its own
  ceiling. Every other chunk is at least 55 KB inside the general rule.
- The whole-tour figure is `initial + every deferrable chunk`, which is what a
  visitor who walks all seven stops actually downloads. It is dominated by the
  visualizer (63 KB of 177 KB); a visitor who leaves before that stop downloads
  113,159 B (Bun).

## 2. The baseline, and the two figures that do not reproduce

The spec says the budgets are measured *against the current baseline*, which it
states as **82.6 KB gzip of first-party JavaScript in total**. That figure does not
reproduce, and neither does the figure this ticket's hand-off quoted. What does:

Measured on the **untouched baseline commit `b67d181`** (which is also `prod` today,
and the commit the spec names as its baseline), built from a clean checkout and
gzipped by the repo's own method (`servedScripts.ts` + `scripts/gzip-sizes.mjs`):

| Baseline `b67d181` — its 4 first-party files | Node v26.7.0 | Bun 1.4.0 |
| :--- | ---: | ---: |
| `client.Cd-EeyjT.js` | 65,821 B | 66,534 B |
| `HeroDbViewer.rUBGFDeY.js` | 14,311 B | 14,469 B |
| `react.CvnImTBr.js` | 3,023 B | 3,009 B |
| `landing.js` | 2,629 B | 2,633 B |
| **Total at first interaction = total for the whole page** | **85,784 B (83.77 KB)** | **86,645 B (84.61 KB)** |

So:

- **The spec's 82.6 KB (84,582 B) does not reproduce.** The same measurement on the
  same commit with the same method reads 85,784 B under Node — 1,202 B (1.4 %) more
  — and 86,645 B under Bun. The spec states no engine and no byte count, so there is
  nothing to reconcile it against; treat 82.6 KB as a rounded pre-implementation
  estimate rather than a measurement.
- **The 89,666 B figure in this ticket's hand-off is not the baseline either.** It
  reproduces *exactly* — but at `376f81b` ("[15] Integrate Background Field"), i.e.
  the **redesigned page** after the background field landed, not the page before the
  redesign:

  | Commit | Initial graph | Node | Bun |
  | :--- | :--- | ---: | ---: |
  | `b67d181` (spec baseline / `prod`) | 4 files | 85,784 B | 86,645 B |
  | `376f81b` (branch, after ticket 15) | 5 files | **89,666 B** | 90,536 B |
  | this tip (after ticket 14 + this ticket) | 14 files | **87,887 B** | **88,658 B** |

  `376f81b`'s own commit message records the 89,666 B **total** (and says the
  pre-merge tree measured 87,767 B); the "89,666 B → 90,950 B" pair belongs to
  `8407714` (ticket 13), not to it. The hand-off read 89,666 B as "the untouched
  baseline". It is 3,882 B *above* the untouched baseline under Node.

**Nothing measured here is worse than the baseline's own budget position.** The
redesign's initial graph is **2,103 B larger than the pre-redesign page** (Node:
87,887 vs 85,784) and **1,779 B smaller under Node / 1,878 B smaller under Bun
than it was at ticket 15** (89,666 → 87,887 and 90,536 → 88,658) — that is the
cost of the Guided Tour island (4,616 B of chunk plus its
`jsx-runtime`/`preload-helper` splits) partly paid back when ticket 14 turned the
timeline's panels into static markup. It fits the budget the spec wrote for it
(92,160 B) with 3,502 B to spare under the worse engine.

## 3. LCP and CLS

**Method.** `agent_browser` cannot throttle network or CPU, so its numbers cannot
answer a budget written for *"a mid-range phone over 4G"*. These were measured with
[`../throttled-perf.mjs`](../throttled-perf.mjs) over the DevTools Protocol, using
Lighthouse's standard mobile surrogate and **the HTTP cache disabled** (a warm cache
hides the whole effect):

- 390 x 844 at DPR 3, 150 ms RTT, 1.6 Mbps down / 750 kbps up, **4x CPU slowdown**
- LCP and CLS from a `PerformanceObserver` installed before any page script
  ([`../perf-observer.js`](../perf-observer.js)), CLS read again after scrolling the
  whole document so a shift caused by a lazily loaded panel still counts
- **Engine: Google Chrome for Testing 153.0.8010.12**, headless, macOS arm64 host
- **This is a lab measurement, not field data.** There is no CrUX/RUM here; it says
  what one cold load costs on a synthetic slow link.

Raw output: [`performance.json`](./performance.json). Every profile is measured
twice.

| Profile | Viewport | LCP #1 | LCP #2 | CLS #1 | CLS #2 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **`mobile-4g`** (the budget's condition) | 390x844 @ DPR 3 | **1,264 ms** | **1,264 ms** | **0.000005** | **0.000005** |
| `mobile-4g-fonts-blocked` (control) | 390x844 @ DPR 3 | 1,268 ms | 1,272 ms | 0 | 0 |
| `mobile-unthrottled` | 390x844 @ DPR 3 | 44 ms | 56 ms | 0 | 0 |
| `desktop-4g` | 1440x900 | 1,248 ms | 1,272 ms | 0.0008 | 0.0008 |
| `desktop-unthrottled` | 1440x900 | 44 ms | 64 ms | 0.0008 | 0.0008 |

For cross-reference, the same pages measured through `agent_browser` (Chrome 148,
no throttle, same local server): LCP **84 ms** at 390x844 and **68 ms** at 1440x900,
CLS **0** with zero shifts in both.

### LCP: PASS, with room

**1,264 ms against a 2,000 ms budget.** FCP equals LCP in every run: the largest
paint is the first paint, because the hero's text is in the served HTML and nothing
about it waits for a script. The LCP element under the mobile surrogate is the hero
sub-headline (`p.mt-6.text-lg …`) at 390 px and the `<h1>` at 1440 px — both
server-rendered text, never an image or a canvas.

The budget's remaining headroom (~720 ms) is what the island costs if it arrives
late: the island is `client:visible` and hydrates *after* the hero has painted, so a
slow chunk cannot delay the LCP element.

### CLS is now 0 on a cold mobile load

**0.000005 at 390 px, 0.0008 at 1440 px, 0 warm — against a budget of "CLS ≈ 0".**
Before the fix in this section it was **0.0910** at 390 px and **0.0034** at 1440 px,
and it was escalated rather than accepted: *"a budget overrun is a defect, not a
trade-off to note."*

**The defect, as measured.** Both shifts happened at ~2.55 s, when the last web font
finished (Literata `responseEnd` 2,535 ms; Outfit 2,135 ms; Space Mono 1,829 ms under
the 4G surrogate). The largest moved the hero by **50 px** — one extra line in the
`<h1>`:

```
0.0824  DIV.hero-screenshot y:539->589   P.mt-6.text-lg y:289->339   #text y:161->153
0.0086  #text y:292->291   BUTTON y:578->578
```

The cause was proven rather than inferred: with every `.woff2` blocked, CLS was
**0.0910 → 0.0000** with zero shifts and LCP unchanged, so the whole shift was the
web-font swap. The `@fontsource` stylesheets declare `font-display: swap` and ship no
`optional` variant (there is no `optional.css` in any of the three packages), so the
display face always arrives after first paint on a slow link.

**The fix: metrically matched fallbacks.** Each family now has a fallback face that
wears the web font's measurements, declared in `www/DESIGN.md` (Typography →
*Metrically matched fallbacks*) and written as `@font-face` in
[`../../src/styles/global.css`](../../src/styles/global.css):

| Family | Fallback face prefers | `size-adjust` | `ascent-override` | `descent-override` | `line-gap-override` |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Literata Variable | Georgia, Times New Roman | 105.66% | 111.68% | 29.34% | 0% |
| Outfit Variable | Arial, Helvetica, Liberation Sans | 98.15% | 101.88% | 26.49% | 0% |
| Space Mono | Courier New, Liberation Mono | 101.98% | 109.82% | 35.3% | 0% |

The descriptors are measurements of the two font files, taken in the page at 100 px
(canvas `fontBoundingBoxAscent/Descent` plus the width of a Latin corpus): `size-adjust`
is the web font's average advance divided by the fallback's, and each override is the
web font's metric per em divided by that same factor (which is how the browser
composes them). With them, the `<h1>` breaks into the same words before and after the
swap, so nothing below it moves.

**The control that proves the metric match is what fixed it.** Re-running the
identical profile against a build whose three `@font-face` rules keep their names and
`src` but lose the four descriptors (i.e. the fallback the page had before) brings the
defect straight back:

| Profile | Before the fix (recorded) | Fallback with the descriptors removed | With the matched fallback |
| :--- | ---: | ---: | ---: |
| `mobile-4g` @ 390x844 | **0.0910** (2 shifts) | **0.0898** (2 shifts) | **0.000005** (1 zero-value shift) |
| `desktop-4g` @ 1440x900 | **0.0034** (2 shifts) | **0.0033** (2 shifts) | **0.0008** (2 shifts) |
| `mobile-4g-fonts-blocked` | 0.0000 (0 shifts) | 0.0000 (0 shifts) | 0 (0 shifts) |

The middle column is the control: same page, same fonts, same throttle, no metric
match → same 50 px hero shift (`DIV.hero-screenshot y:539->589`) as before the fix.
It is reproduced by deleting the four descriptors from the three `@font-face` rules in
`global.css`, rebuilding and re-running the command above; the final column is
[`performance.json`](./performance.json).

**The web font is still the face the page renders.** A fix that "reached CLS 0" by
stopping the fonts from loading would pass this measurement and mean nothing, so every
profile records a font proof (`finalState.fontProof` in `performance.json`): the
font-loading API's own answer for each family, and the width of one string rendered in
the web font versus in the fallback at 100 px.

| Family | `document.fonts.check` | Web font (px) | Fallback (px) | Difference |
| :--- | :---: | ---: | ---: | ---: |
| Literata Variable | **true** | 2,217.50 | 2,226.55 | 0.41 % |
| Outfit Variable | **true** | 2,073.98 | 2,100.41 | 1.27 % |
| Space Mono | **true** | 2,815.20 | 2,815.11 | 0.003 % |

Both halves matter: the widths differ (so the web font is what rendered — two equal
numbers would mean the fallback did), and they are within ~1 % (so the swap moves
almost nothing). The fonts-blocked control reads the other way round: `loaded: false`
for Literata and Outfit, and the web-font column falls back to the **last-resort**
face at 1,969.09 px — the font never arrived, which is what that profile is for.

**What the fix costs.** Two things, both stated rather than hidden:

- **The fallback is the local font, not the platform UI font.** Body copy now renders
  in Arial for the moment before Outfit arrives, where it used to render in the
  system UI font, and a glyph the web fonts' latin subset does not cover (the `→` in
  a download filename) is rendered by the fallback face even after the swap. A
  predictable fallback is the whole point — an OS-dependent one cannot be
  metric-matched at all.
- **The reflow is gone; the swap is not.** The faces still change, so a run of text
  can move by a fraction of a pixel when its advance widths change: 0.0008 at 1440 px
  (`#text y:190->190`, a text node whose box widened by a fraction, and one zero-value
  entry) and a single zero-value shift at 390 px. Removing even that would mean
  `font-display: optional`, i.e. not applying the declared display face at all on a
  slow connection — a design consequence `DESIGN.md` declines.

`font-display: optional` was **not** chosen, and neither was a preload: a preload of
the two above-the-fold `.woff2` files still finishes after first paint at 1.6 Mbps, so
it moves the number on a fast link and not on the slow one the budget names.
