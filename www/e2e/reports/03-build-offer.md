# Flow 3 — the emphasised build offer follows the emulated platform, including the Intel switch

**Stories:** 11 (Windows gets one obvious file), 12 (Apple Silicon emphasised for a
Mac), 13 (an Intel Mac gets a visible way to switch without hunting), 14 (Linux
emphasises `.deb` with the other two beside it), 15 (an undeterminable platform gets
every build), 16 (no-JS parity — see flow 1).

**Verdict: PASS** in all seven runs. In every run **all six offers stayed present,
visible and linked**; the only thing the script changes is which one is promoted.

*Re-run after the download section was relaid out from three equal-weight card
groups into one list of rows per platform with the detected build promoted to the
top of the column as the page's single card. The runs, viewports and emulation are
unchanged; the measurements below are from that re-run.*

## Engine and viewports

| | |
| :--- | :--- |
| Engine | Chrome 148.0.7778.167 (`agent_browser`'s Chromium), headless |
| Desktop runs | **1440 x 900**, DPR 1 |
| Mobile run | **390 x 844**, DPR 1 |
| Page | `http://127.0.0.1:4399/` |

## How the user agent was emulated (and why two mechanisms)

`agent_browser --user-agent` replaces `navigator.userAgent` and nothing else. The
page's detector (`www/public/landing.js` → `detectedPlatform()`) reads **both**
`navigator.userAgent` and `navigator.platform`, and keeps `navigator.platform`
host-dependent: a "Windows" user agent on a Mac host still reports `MacIntel`, so
the page — correctly — kept saying macOS. Measured directly:

```
--user-agent "Mozilla/5.0 (Windows NT 10.0; Win64; x64) …"  →  platform: "MacIntel"  state: "macos"
```

So each run emulates **the pair a real browser on that OS reports**: the user agent
with the launch flag, `navigator.platform` with a launch-scoped `--init-script` that
defines it before any page script. That is the same pair CDP's
`Emulation.setUserAgentOverride` sets, and it is written out in
[the README](../README.md#flow-3--the-emphasised-build-offer-per-user-agent).

The macOS runs needed no emulation at all: the recording host is a Mac, so the
default user agent and `MacIntel` are genuine.

## Steps (per run)

1. Fresh session: `open` with the run's `--user-agent` and `--init-script`.
2. `set viewport`, `reload`.
3. Read `navigator.platform`, the section's `data-build-offer-state`, the id of
   every `[data-emphasised]` offer, the count of offers, whether each is laid out
   and has an `href`, the order of the platform groups, the first row of each
   group, the `aria-current` switch, and the hero download CTA.
4. For the Intel and RPM runs: click the switch by its own hook
   (`agent_browser click '[data-build-choice="x64"]'` / `…="rpm"`), `wait 400`, read
   the same again. Click the selector, not `find role link --name Intel`: the
   macOS rows' links name their chip too, so a name lookup can land on the row
   instead of the switch and leave the state unchanged.

## Results

| Run | `navigator.platform` | State | Emphasised | Offers present & visible | Switch `aria-current` |
| :--- | :--- | :--- | :--- | :---: | :--- |
| Windows | `Win32` | `windows` | `offer-windows-x64` | **6 / 6** | none |
| macOS | `MacIntel` | `macos` | `offer-macos-aarch64` | **6 / 6** | `Apple Silicon` |
| macOS → Intel switch | `MacIntel` | `macos:x64` | `offer-macos-x64` | **6 / 6** | `Intel` |
| Linux | `Linux x86_64` | `linux` | `offer-linux-deb` | **6 / 6** | `.deb` |
| Linux → RPM switch | `Linux x86_64` | `linux:rpm` | `offer-linux-rpm` | **6 / 6** | `.rpm` |
| Mobile (iPhone UA) | `iPhone` | `mobile` | *none* | **6 / 6** | none |
| Unknown UA | `""` | `unknown` | *none* | **6 / 6** | none |

No run promoted more than one offer. `mobile` and `unknown` promoted none and kept the
served group order, which is the spec's "never guesses wrong at me".

### The Intel switch, in detail

Clicking the `Intel` link (an ordinary `<a href="#offer-macos-x64"
data-build-choice="x64">`, so it works with a real pointer click and also without a
script as an in-page link) moved the emphasis from Apple Silicon to Intel:

```json
{
  "state": "macos:x64",
  "emphasised": ["offer-macos-x64"],
  "aarchVisible": true,
  "aarchHref": "…/download/v0.9.2/Gridline_0.9.2_aarch64.dmg",
  "x64Href": "…/download/v0.9.2/Gridline_0.9.2_x64.dmg",
  "switchesCurrent": ["Intel"],
  "firstRowInMacos": "offer-macos-x64"
}
```

The Apple Silicon build keeps its own link and its own filename — it becomes the
first row of the macOS list, not a hidden alternative. `aria-current="true"` moved
to the switch that is now the current one, and focus moved to the promoted build
itself (the fragment target), so a keyboard visitor lands on what they asked for.

### The promotion is a DOM move, so reading order is visual order

Measured on the same builds, before and after a switch:

| Probe | macOS | Windows | Linux | Mobile / unknown |
| :--- | :--- | :--- | :--- | :--- |
| Group order (`data-build-offer-group`) | `macos, windows, linux` | `windows, macos, linux` | `linux, macos, windows` | `macos, windows, linux` (served) |
| First row of the detected group | `macos-aarch64` (→ `macos-x64` after the switch) | `windows-x64` | `linux-deb` (→ `linux-rpm`) | — |
| Promoted card height | 249 px | 249 px | 249 px | rows only, 89–110 px |
| A row's height | 90 px | 90 px | 90 px | 89–110 px |
| Offers in the section | 6 | 6 | 6 | 6 |

The card is **2.8× the height of a row** and is the first thing in the section. No
`order`/`transform` is involved: the group and the row are moved in the DOM, and a
`scrollIntoView`-free `insertBefore` only happens when the node is not already
first, so re-applying a choice never moves the node a visitor is standing on.

Keyboard reachability, measured in the same run: every `[data-build-choice]` is an
`<a href="#offer-…">` with `tabIndex === 0`, `element.focus()` lands on it, `Enter`
activates it (state `macos:x64` after pressing `Enter` on `Intel`), and within every
group the switch comes **after** the rows it switches between. The section's
focusable order matches its painted order: no focusable sits above the one before
it.

### The hero download CTA follows the same decision

| Run | Hero CTA `href` |
| :--- | :--- |
| Windows | `…/releases/download/v0.9.2/Gridline_0.9.2_x64-setup.exe` (straight to the file) |
| macOS / Linux | `/#download` (to the section, because no architecture or package can be guessed) |
| Mobile / unknown | `…/releases` (the honest destination) |

### No state claims an architecture or a package the browser did not report

Nothing in any state claims an architecture the browser reported: macOS shows both
`aarch64` and `x64` in every state and only moves which one is highlighted; Linux
shows `.deb`, `.rpm` and the AppImage in every state.

## The nav-overlap observation from the first run — now fixed

The first run of this flow recorded a defect it deliberately did not fix: jumping to
an offer (the switch is an in-page anchor) left the top of the card behind the 69 px
fixed navigation bar, because `scroll-margin-top` was `0px` on the offer cards.

The relayout fixed it as part of the section's own change: `.build-offer` now
carries `scroll-margin-top: 8rem` (a declared spacing step, `32`). Measured after
the RPM switch, `#offer-linux-rpm` sits at `top: 123px` — clear of the 69 px nav,
whose bottom edge is at `69` — with `scroll-margin-top: 128px` computed. The same
run measured the Intel switch: `#offer-macos-x64` at `top: 128px`. The defect is
gone, not worked around.

## Screenshots

- [`../screenshots/03-macos-intel-switch-1440.jpg`](../screenshots/03-macos-intel-switch-1440.jpg)
  — the Intel switch applied: `FOR THIS MACHINE` on the promoted Intel card, Apple
  Silicon still present as the next row with its own link.
- [`../screenshots/03-mobile-no-emphasis-390.jpg`](../screenshots/03-mobile-no-emphasis-390.jpg)
  — an iPhone user agent at 390 px: every build a row, nothing promoted, in the
  order the page served.
