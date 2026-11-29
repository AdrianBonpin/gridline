# Performance budgets — measured, not assumed

Every number below is a measurement on the built site (`bun run build:www`, then
`www/dist` served as static files). The budgets come from the spec's **Performance
budgets** bullet, including its **65 KB amendment for the schema-visualizer panel**.

Verdict summary:

| Budget | Limit | Measured (worse engine) | Verdict |
| :--- | ---: | ---: | :--- |
| First-party JS at first interaction | 92,160 B | **88,658 B** (Bun) | **PASS** — 3,502 B spare |
| Largest lazily loaded panel (visualizer, amended) | 66,560 B | **63,171 B** (Bun) | **PASS** — 3,389 B spare |
| Largest lazily loaded panel, every *other* panel | 61,440 B | **4,102 B** (Bun, `TabWorkspace`) | **PASS** |
| Total first-party JS for a visitor who walks the whole tour | 204,800 B | **166,497 B** (Bun) | **PASS** — 38,303 B spare |
| LCP, mid-range phone over 4G | ≤ 2,000 ms | **1,280 ms** | **PASS** |
| CLS | ≈ 0 | **0.091** at 390 px on a cold 4G load, **0.000** warm, **0.0034** at 1440 px | **FAIL as stated** — see [CLS](#cls-is-not-0-on-a-cold-mobile-load) |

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
| **First-party JS at first interaction** (`/`, 14 files) | 87,887 B | **88,658 B** | 92,160 B | **PASS** |
| Deferrable chunks (every panel and part, 11 files) | 77,094 B | **77,839 B** | — | — |
| Largest lazily loaded panel other than the visualizer (`TabWorkspace`) | 4,086 B | **4,102 B** | 61,440 B | **PASS** |
| Visualizer panel graph (shell + diagram) | 62,461 B | **63,171 B** | 66,560 B *(amended)* | **PASS** |
| — the diagram's own chunk (`SchemaDiagram.*.js`) | 61,567 B | **62,280 B** | 66,560 B *(amended)* | **PASS** |
| **Whole tour** (initial + every deferrable chunk, 25 files) | 164,981 B | **166,497 B** | 204,800 B | **PASS** |
| The canvas's stylesheet (CSS, not JS; listed for completeness) | 2,562 B | 2,576 B | not JS | — |

Notes that make the PASSes mean what they say:

- The **only** eager panel is the one the tour opens on (`Home`); the other six are
  separate chunks fetched when their stop is first shown, none reachable statically
  from the initial graph, and none named by a `modulepreload`/`preload` hint. That
  is asserted, not eyeballed.
- The visualizer's 63,171 B is inside its **65 KB (66,560 B) amended ceiling** — the
  amendment the user approved for that one panel because `@xyflow/react` ships as a
  single pre-bundled module that does not tree-shake ([ADR 0007](../../../docs/adr/0007-visualizer-panel-budget.md)).
  It is 1,731 B over the *general* 60 KB per-panel rule and 3,389 B under its own
  ceiling. Every other chunk is at least 57 KB inside the general rule.
- The whole-tour figure is `initial + every deferrable chunk`, which is what a
  visitor who walks all seven stops actually downloads. It is dominated by the
  visualizer (63 KB of 166 KB); a visitor who leaves before that stop downloads
  103,326 B (Bun).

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

  `376f81b`'s own commit message records "89,666 B → 90,950 B" and calls the
  pre-merge tree 87,767 B; the hand-off read 89,666 B as "the untouched baseline".
  It is 3,882 B *above* the untouched baseline under Node.

**Nothing measured here is worse than the baseline's own budget position.** The
redesign's initial graph is **2,103 B larger than the pre-redesign page** (Node:
87,887 vs 85,784) and 925 B smaller than it was at ticket 15 — that is the cost of
the Guided Tour island (4,616 B of chunk plus its `jsx-runtime`/`preload-helper`
splits) partly paid back when ticket 14 turned the timeline's panels into static
markup. It fits the budget the spec wrote for it (92,160 B) with 3,502 B to spare
under the worse engine.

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
| **`mobile-4g`** (the budget's condition) | 390x844 @ DPR 3 | **1,276 ms** | **1,280 ms** | **0.0910** | **0.0910** |
| `mobile-4g-fonts-blocked` (control) | 390x844 @ DPR 3 | 1,260 ms | 1,264 ms | 0.0000 | 0.0000 |
| `mobile-unthrottled` | 390x844 @ DPR 3 | 40 ms | 44 ms | 0 | 0 |
| `desktop-4g` | 1440x900 | 1,272 ms | 1,276 ms | 0.0034 | 0.0034 |
| `desktop-unthrottled` | 1440x900 | 132 ms | 152 ms | 0.0000 | 0.0039 |

For cross-reference, the same pages measured through `agent_browser` (Chrome 148,
no throttle, same local server): LCP **84 ms** at 390x844 and **68 ms** at 1440x900,
CLS **0** with zero shifts in both.

### LCP: PASS, with room

**1,280 ms against a 2,000 ms budget.** FCP equals LCP in every run: the largest
paint is the first paint, because the hero's text is in the served HTML and nothing
about it waits for a script. The LCP element under the mobile surrogate is the hero
sub-headline (`p.mt-6.text-lg …`) at 390 px and the `<h1>` at 1440 px — both
server-rendered text, never an image or a canvas.

The budget's remaining headroom (~720 ms) is what the island costs if it arrives
late: the island is `client:visible` and hydrates *after* the hero has painted, so a
slow chunk cannot delay the LCP element.

### CLS is not 0 on a cold mobile load

**0.091 at 390 px / 0.0034 at 1440 px, against a budget of "CLS ≈ 0".** This is
reported as a **finding, not accepted silently.**

Both shifts happen at ~2.55 s, which is when the last web font finishes (Literata,
`responseEnd` 2,535 ms; Outfit 2,135 ms; Space Mono 1,829 ms under the 4G
surrogate). The largest one moves the hero by **50 px**:

```
0.0824  DIV.hero-screenshot y:539->589   P.mt-6.text-lg y:289->339   #text y:161->153
0.0086  #text y:292->291   BUTTON y:578->578
```

**The cause was proven, not inferred.** Re-running the identical profile with every
`.woff2` blocked moves CLS from **0.0910 → 0.0000** with zero shifts, while LCP is
unchanged (1,260/1,264 ms vs 1,276/1,280 ms). So the entire shift is the web-font
swap: the hero renders in the fallback face, and when Literata arrives the line
boxes grow and push everything below the headline down 50 px.

Why the budget number passes on a fast connection and fails on a slow one: the swap
is invisible when the font lands before first paint (CLS 0 at 40 ms LCP unthrottled)
and visible when it lands 2.5 s later. Google's own "good" threshold is 0.1, so 0.0910
is just inside "good" — it is not "≈ 0", and it is a 50 px jump a phone visitor can
see.

**Not fixed here, deliberately.** The candidate fixes are a design decision, not a
bug fix, and each has a cost:

1. `font-display: optional` for the display faces — removes the swap (and the shift)
   entirely, at the price of showing the fallback face for the whole page view on a
   slow connection.
2. Fallback-font metric overrides (`size-adjust` / `ascent-override` on a
   `@font-face` for the fallback) — keeps the swap and removes the reflow, at the
   price of a hand-tuned second font descriptor per face, which is a typography
   change on a page governed by `www/DESIGN.md`.
3. Preloading the two above-the-fold `.woff2` files — helps on a fast link and does
   **not** remove the shift on a slow one, because a preload still finishes after
   first paint at 1.6 Mbps.

All three are visible typography decisions for the maintainer rather than the
evidence ticket, so this is escalated with the measurement and the control
experiment instead of being changed unasked.
