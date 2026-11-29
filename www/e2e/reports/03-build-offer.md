# Flow 3 — the emphasised build offer follows the emulated platform, including the Intel switch

**Stories:** 11 (Windows gets one obvious file), 12 (Apple Silicon emphasised for a
Mac), 13 (an Intel Mac gets a visible way to switch without hunting), 14 (Linux
emphasises `.deb` with the other two beside it), 15 (an undeterminable platform gets
every build), 16 (no-JS parity — see flow 1).

**Verdict: PASS** in all seven runs. In every run **all six offers stayed present,
visible and linked**; the only thing the script changes is which one is emphasised.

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
   and has an `href`, the `aria-current` switch, and the hero download CTA.
4. For the Intel and RPM runs: `find role link click --name <switch>`, `wait 400`,
   read the same again.

## Results

| Run | `navigator.platform` | State | Emphasised | Offers present & visible | Switch `aria-current` |
| :--- | :--- | :--- | :--- | :---: | :--- |
| Windows | `Win32` | `windows` | `offer-windows-x64` | **6 / 6** | none |
| macOS | `MacIntel` | `macos` | `offer-macos-aarch64` | **6 / 6** | `aarch64` |
| macOS → Intel switch | `MacIntel` | `macos:x64` | `offer-macos-x64` | **6 / 6** | `x64` |
| Linux | `Linux x86_64` | `linux` | `offer-linux-deb` | **6 / 6** | `deb` |
| Linux → RPM switch | `Linux x86_64` | `linux:rpm` | `offer-linux-rpm` | **6 / 6** | `rpm` |
| Mobile (iPhone UA) | `iPhone` | `mobile` | *none* | **6 / 6** | none |
| Unknown UA | `""` | `unknown` | *none* | **6 / 6** | none |

No run emphasised more than one offer. `mobile` and `unknown` emphasised none, which
is the spec's "never guesses wrong at me".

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
  "switchesCurrent": ["x64"]
}
```

The Apple Silicon card keeps its own link, its own filename and its place in the
grid — the emphasis moved, nothing was replaced or hidden. `aria-current="true"`
moved to the switch that is now the current one.

### The hero download CTA follows the same decision

| Run | Hero CTA `href` |
| :--- | :--- |
| Windows | `…/releases/download/v0.9.2/Gridline_0.9.2_x64-setup.exe` (straight to the file) |
| macOS / Linux | `/#download` (to the section, because no architecture or package can be guessed) |
| Mobile / unknown | `…/releases` (the honest destination) |

### macOS and Linux emphasis is Safari-free of architecture guessing

Nothing in any state claims an architecture the browser reported: macOS shows both
`aarch64` and `x64` in every state and only moves which one is highlighted; Linux
shows `.deb`, `.rpm` and the AppImage in every state.

## One layout observation from this flow (reported, not fixed)

Clicking a switch is an in-page anchor to the offer card, and the fixed nav
(69 px, `position: fixed`) covers the top of the card that was jumped to: after the
Intel switch, `#offer-macos-x64` sits at `top: 0` with `scroll-margin-top: 0px`, so
69 px of it — including the "Intel" title — are behind the nav. The same applies to
the Linux package switches and to the hero's `#download` jump.

It is visible in
[`03-macos-intel-switch-1440.jpg`](../screenshots/03-macos-intel-switch-1440.jpg),
where the nav band crosses the two macOS cards. It is a real defect but it is not
this ticket's to fix: the correction is `scroll-margin-top` on the offer cards and
the section anchors, which is a **declared-scale** value (`scroll-mt-*` is already
in `www/src/lib/designScale.ts`'s spacing prefix list) and therefore a design
decision on the ticks that govern the Build Offer section — a wider change than an
evidence ticket should make unasked. Reported to the maintainer instead of accepted
silently.

## Screenshots

- [`../screenshots/03-macos-intel-switch-1440.jpg`](../screenshots/03-macos-intel-switch-1440.jpg)
  — the Intel switch applied: `FOR THIS MACHINE` on the Intel card, Apple Silicon
  still present with its own link.
- [`../screenshots/03-mobile-no-emphasis-390.jpg`](../screenshots/03-mobile-no-emphasis-390.jpg)
  — an iPhone user agent: six offers, single column, nothing emphasised.
