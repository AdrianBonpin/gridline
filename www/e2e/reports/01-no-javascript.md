# Flow 1 — the page renders all content with JavaScript disabled

**Story:** 2 ("the page to render fully even if a script fails"), 16 ("every build
offer visible with equal weight"), 31 ("text and layout immediately").

**Verdict: PASS**, and it is a real browser observation — JavaScript was actually
off, not simulated by reading the HTML.

*Re-run after the download section became one list of rows per platform with the
detected build promoted by the page's script. With scripting off there is no
promotion to make, so the served rows are the whole section — this flow is what
holds that parity.*

## How JavaScript was actually disabled

`agent_browser` exposes no JavaScript switch. Chromium itself has one, and
`agent_browser` passes launch arguments through, so the run used the browser's own
engine switch:

```bash
agent_browser --args --blink-settings=scriptEnabled=false open http://127.0.0.1:4399/
```

That disables Blink's script execution for the whole browser, which is what a
"block JavaScript" setting does. The evidence that it took effect is a **positive
control**: three attributes that only a script can write.

| Probe | Meaning | Observed |
| :--- | :--- | :--- |
| `[data-build-offer-section]` `data-build-offer-state` | written only by `www/public/landing.js` | `null` — never written |
| `astro-island[ssr]` | Astro removes `ssr` when the island hydrates | present → React never hydrated |
| `<html class>` from the theme block | set by the inline theme script | absent |

Checks driven from the page under this mode (all must be true):

```js
scriptStateSet === null
islandSsr === true
document.querySelectorAll('[data-build-offer][data-emphasised]').length === 0
```

## Engine and viewport

| | |
| :--- | :--- |
| Engine | Chrome 148.0.7778.167 (`agent_browser`'s Chromium), headless |
| Viewport | **1440 x 900**, DPR 1 (`set viewport 1440 900` + `reload`) |
| Page | `http://127.0.0.1:4399/` — a preview of the built `www/dist` |

## Steps

1. Launch with `--args --blink-settings=scriptEnabled=false`, open `/`.
2. `set viewport 1440 900`, then `reload` (so layout is measured at the final size).
3. Probe the three script-only attributes above.
4. For each of `nav`, `hero`, `download`, `features`, `timeline`, `oss`, `faq`:
   `present`, layout height, and `innerText` length.
5. Count the build offers, and check each has `href`, a laid-out box and no
   `data-emphasised`.
6. Count the 7 tour stop buttons, the 9 `role="region"` panels, the FAQ items and
   the 6 timeline steps.
7. Sweep every descendant of those sections for `display:none`, `visibility:hidden`
   or `opacity:0`, and identify each hit.
8. Screenshot `#download` and `#hero`.

## Result

| Section | Present | Height (px) | Text (chars) |
| :--- | :---: | ---: | ---: |
| `#nav` | yes | 69 | 43 |
| `#hero` (incl. the Demo Replica) | yes | 1592 | 752 |
| `#download` (the Build Offer) | yes | 1707 | 2272 |
| `#features` | yes | 1998 | 2673 |
| `#timeline` | yes | 2998 | 4281 |
| `#oss` | yes | 506 | 289 |
| `#faq` | yes | 1372 | 924 |

Whole-page text: **11,980 characters**; document height 10,994 px.

**Build Offers — all six, equal weight** (no `data-emphasised` on any of them):

| Offer | Visible | Height | `href` |
| :--- | :---: | ---: | :--- |
| `offer-macos-aarch64` | yes | 89 | `…/download/v0.9.2/Gridline_0.9.2_aarch64.dmg` |
| `offer-macos-x64` | yes | 90 | `…/download/v0.9.2/Gridline_0.9.2_x64.dmg` |
| `offer-windows-x64` | yes | 110 | `…/download/v0.9.2/Gridline_0.9.2_x64-setup.exe` |
| `offer-linux-deb` | yes | 89 | `…/download/v0.9.2/Gridline_0.9.2_amd64.deb` |
| `offer-linux-rpm` | yes | 90 | `…/download/v0.9.2/Gridline-0.9.2-1.x86_64.rpm` |
| `offer-linux-appimage` | yes | 90 | `…/download/v0.9.2/Gridline_0.9.2_amd64.AppImage` |

Every one of them is a `<li>` row in its platform's `[data-build-offer-list]`, and no
row carries `data-emphasised`, a promoted class or an extra attribute: with no
script, nothing on the page can say which build is "for this machine". The section
is 1707 px tall instead of the 1796 px the card grid took, with the same six builds
and the same filenames.

The macOS and Linux "Which chip? / Which package?" switches are plain in-page
links in this mode (they are rendered, not hidden and not disabled).

**Panels in the served markup — 9 `role="region"` regions, all with text:**

`Home panel` (261 chars, hero) · `Query editor panel` (746, feature showcase) ·
`Changes panel` (190, feature showcase) · `Home panel` (261) ·
`Explorer panel` (818) · `Query editor panel` (746) · `Changes panel` (190) ·
`Objects panel` (554) · `Tools panel` (588) — the last six are the feature
timeline's six static steps.

7 tour stop buttons, 11 FAQ items, 6 timeline steps: all present in the served
HTML, so a visitor with no script gets the demonstration and every answer.

## The only hidden elements, and why they are not a violation

Four descendants of the content sections compute to `display:none`, and none of
them is content:

- 1 `<style>` and 2 Astro runtime `<script>` elements — never rendered content.
- 1 `<span class="theme-icon-sun hidden">` inside the navigation. It is the
  light-mode half of the theme toggle, which the theme block un-hides when the
  page is in light mode; in dark mode (and with scripts off, which never leaves
  dark) the moon half is the icon served. A two-glyph state swap on a button that
  is `aria-label`led either way, not hidden content — the same judgement
  `no-js-visibility.test.ts` records for the class-versus-attribute distinction.

Nothing is hidden *in anticipation of* a script. The old failure mode (content at
`opacity: 0` until an animation library loads) is gone: the sweep found no
`opacity: 0` and no `visibility: hidden` on any content.

**Re-run note (the tour's own chrome).** The seven stop dots and the pause control
the table above counts are now removed for a scriptless visitor, by a reviewed
`<noscript>` rule (`[data-tour-controls]` — see `no-js-visibility.test.ts` and
`sections/HeroSection.astro`): all eight are buttons whose only behaviour is the
island's JavaScript, so with no script they are eight controls that provably cannot
do what their labels say. They are still in the served HTML; the rule only stops
them being painted. Everything this flow exists to prove is unchanged — the stop's
description, the Demo Replica with every panel in it, and all six build offers are
served and visible with JavaScript disabled.

## Screenshots

- [`../screenshots/01-no-javascript-build-offers-1440.jpg`](../screenshots/01-no-javascript-build-offers-1440.jpg)
  — six rows under three platform headings, nothing promoted, every filename and
  link present.
