# Flow 5 — the console is clean on every page

**Seam it covers:** the browser-flows seam's "hydration failures, console errors"
row. A hydration error, a failed chunk import, or a runtime exception in
`landing.js` / the island / the background field shows up here and nowhere else.

**Verdict: PASS** on all four pages.

## Engine and viewports

| | |
| :--- | :--- |
| Engine | Chrome 148.0.7778.167 (`agent_browser`'s Chromium), headless |
| Viewport | **1440 x 900**, DPR 1 for all four pages |
| Pages | `/`, `/roadmap/`, `/changelog/`, `/404.html` |

## Steps (per page)

1. `open <page>`.
2. `console --clear` and `errors --clear` — the buffers are per session, so a
   previous page's messages cannot be attributed to this one.
3. `reload` (so the page's own scripts run fresh against a cleared buffer).
4. `wait 1500` for hydration, the deferred chunks and the background field.
5. On `/` only: scroll to the document bottom, wait 2.5 s, scroll back to the top,
   wait 1.2 s — this is what makes the pinned timeline's pinning script run and the
   canvas field animate, which is where a scroll-driven script would throw.
6. `console` and `errors`.

## Result

| Page | Console messages | Page errors | Hydrated | Notes |
| :--- | ---: | ---: | :---: | :--- |
| `/` | **0** | **0** | yes | after a full-page scroll: island hydrated, background canvas present, timeline steps rendered |
| `/roadmap/` | **0** | **0** | n/a | the page ships no island |
| `/changelog/` | **0** | **0** | n/a | 26,687 characters of release notes rendered, `h1` "Release notes" |
| `/404.html` | **0** | **0** | n/a | `h1` "Lost in the schema.", title "Page not found · Gridline" |

The no-third-party-script constraint is also visible in the network log for `/`:
the only cross-origin request is the unchanged analytics script
(`https://stat.ranio.xyz/api/script.js`); every other request is same-origin
`dist` output. No new remote origin was introduced.

## What this flow does not prove

A clean console is not a clean runtime: an error swallowed into a caught branch, a
`preventDefault`ed failure or a silently empty panel leaves no console entry. That
is why flows 1, 2 and 4 assert the rendered DOM rather than relying on this one.
