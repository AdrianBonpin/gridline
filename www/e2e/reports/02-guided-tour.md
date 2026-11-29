# Flow 2 — every Guided Tour stop is reachable and each panel renders

**Stories:** 3 (walk a guided tour of real screens), 4 (free clicking inside each
stop), 9 (ignore the script and click anything), 10 (the same demonstration in a
compact layout).

**Verdict: PASS** at both viewport widths. One **layout defect was found and
fixed** while running this flow; it is written up at the end, because it was found
here rather than in the five flows' own assertions.

## Engine and viewports

| | |
| :--- | :--- |
| Engine | Chrome 148.0.7778.167 (`agent_browser`'s Chromium), headless |
| Desktop | **1440 x 900**, DPR 1 |
| Compact | **390 x 844**, DPR 1 (390 px is the CSS width of an iPhone 12–15 in portrait) |
| Page | `http://127.0.0.1:4399/` |

## Steps

1. Open `/`, `set viewport 1440 900`, `reload`.
2. Confirm the island hydrated: `astro-island` no longer carries `ssr`.
3. Read the 7 buttons in `nav[aria-label="Guided tour"]`; their labels are the
   stop labels (`Home`, `Explorer`, `Query editor`, `Changes`,
   `Schema visualizer`, `Objects`, `Tools`).
4. For each button, in order: click it, then poll for
   `#hero [role="region"][aria-label="<label> panel"]` with a non-zero layout box
   and no `#hero [data-panel-pending]` seam (80 x 50 ms ceiling — the deferred
   panels are separate chunks and a second on-demand chunk inside the visualizer).
5. Record the newly `aria-current="step"` button, the region's accessible name,
   its box and its text length.
6. At the visualizer stop, additionally assert the diagram itself:
   `.react-flow` present, `.react-flow__node` count, `.react-flow__edge` count.
7. Repeat the whole matrix at 390 x 844, and record
   `documentElement.scrollWidth` against `clientWidth`.

## Result — 1440 x 900

| # | Stop | `aria-current` moved | Panel region | Size (px) | Text (chars) |
| ---: | :--- | :---: | :--- | ---: | ---: |
| 1 | Home | yes | `Home panel` | 1102 x 480 | 375 |
| 2 | Explorer | yes | `Explorer panel` | 1102 x 480 | 851 |
| 3 | Query editor | yes | `Query editor panel` | 1102 x 480 | 632 |
| 4 | Changes | yes | `Changes panel` | 1102 x 480 | 178 |
| 5 | Schema visualizer | yes | `Schema visualizer panel` | 1102 x 480 | 27 at first read, **422** once the diagram mounts |
| 6 | Objects | yes | `Objects panel` | 1102 x 480 | 494 |
| 7 | Tools | yes | `Tools panel` | 1102 x 480 | 605 |

The stop navigates to the panel it names in every case (`Stop N of 7` in the
caption matches the button), the panel is laid out and opaque
(`opacity: 1`), and the pending seam appears and then clears for each deferred
panel — six of the seven are fetched only when their stop is shown.

**The visualizer is the one stop that needs a second look.** Its 27 characters at
first read are the panel chrome; the React Flow canvas is a second on-demand chunk
inside the already-deferred panel. A genuine click on the stop, then 2.5 s, gives:

```json
{ "canvas": true, "flowNodes": 6, "edges": 2, "chars": 422, "pending": false }
```

Six tables drawn, two crow's-foot relationships, the legend and `public · 6 tables,
2 relationships` rendered — the panel the visitor sees is the diagram, not a
placeholder. (The figure matches the six tables in the demo schema; `dagre` is not
shipped, per ADR 0007.)

## Result — 390 x 844 (compact layout)

| # | Stop | Panel region | Size (px) | Text (chars) |
| ---: | :--- | :--- | ---: | ---: |
| 1 | Home | `Home panel` | 340 x 321 | 375 |
| 2 | Explorer | `Explorer panel` | 340 x 321 | 851 |
| 3 | Query editor | `Query editor panel` | 340 x 321 | 632 |
| 4 | Changes | `Changes panel` | 340 x 321 | 178 |
| 5 | Schema visualizer | `Schema visualizer panel` | 340 x 321 | 27 → the diagram after its chunk lands |
| 6 | Objects | `Objects panel` | 340 x 321 | 494 |
| 7 | Tools | `Tools panel` | 340 x 321 | 605 |

Every panel is 340 px wide inside a 390 px viewport — 25 px of page padding each
side, no panel overflowing its own container, and the same seven stops reachable.
`documentElement.scrollWidth === 390` with no horizontal scrollbar.

## A hydration subtlety this flow exposed (not a defect)

The island is `client:visible`, and at a **short** viewport the replica is not in
view: at 1280 x 633 (the default headless window) the island's content starts at
y = 656, an `IntersectionObserver` reports `isIntersecting: false`, and the tour is
correctly left un-hydrated until the visitor scrolls. An assertion that clicks the
stop buttons in that state does nothing, because the buttons are the server-rendered
markup and nothing is listening yet.

At 1440 x 900 and at 390 x 844 the island hydrates on load (the replica is inside
the first screen), which is why those are the two documented widths. Anyone
re-running this flow at a short viewport must scroll the replica into view first.

## The defect this flow found, and the fix

At 390 x 844 the page had a **horizontal scrollbar**: `documentElement.scrollWidth`
was **546** against a `clientWidth` of **390** — 156 px of sideways pan on a phone.

Cause, measured rather than guessed: the feature showcase's two-column grid
(`www/src/components/sections/FeatureSection.astro`) puts the copy and the query
replica in `lg:col-span-5` / `lg:col-span-7` tracks. A grid item's automatic minimum
size is its **min-content** width, and the replica's min-content width is 522 px, so
below ~546 px the tracks could not shrink and both children were laid out at 522 px.
Setting `min-width: 0` on the two items in the browser collapsed both tracks to
342 px and dropped `scrollWidth` to 390 in the same frame — which identified the
cause without a rebuild.

The fix is one utility class on each of the two grid items (`min-w-0`), with the
measurement recorded in a comment above the grid so it is not removed as tidying.
Re-measured after the rebuild, `scrollWidth === clientWidth` at **320, 360, 390,
414, 768, 1024, 1440 and 1920** px, and the tour matrix above still passes at both
widths. A source-level guard
(`www/src/lib/layout-tracks.test.ts`) fails if a section's `lg:col-span-*` grid item
drops its `min-w-0`, because this is otherwise invisible without a browser.

## Screenshots

None for this flow: the assertions above are DOM measurements, which are stronger
evidence than a picture of a panel. The compact layout is photographed in
[flow 3's mobile screenshot](../screenshots/03-mobile-no-emphasis-390.jpg).
