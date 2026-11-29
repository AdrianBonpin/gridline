# Flow 4 — `/roadmap` renders the future sections first, the shipped archive below

**Stories:** 23 (leads with what is being built next), 24 (the shipped history is
still reachable), 25 (`ROADMAP.md` is the only source).

**Verdict: PASS.**

## Engine and viewport

| | |
| :--- | :--- |
| Engine | Chrome 148.0.7778.167 (`agent_browser`'s Chromium), headless |
| Viewport | **1440 x 900**, DPR 1 |
| Page | `http://127.0.0.1:4399/roadmap/` (`dist/roadmap/index.html`, served statically) |

## Steps

1. `open http://127.0.0.1:4399/roadmap/`, `set viewport 1440 900`, `reload`.
2. Read every `h2`/`h3` with `getBoundingClientRect().top + scrollY`, so the order
   is the rendered order, not the source order.
3. Read the `h3` sequence inside the archive.
4. Click one of the four previously-dead `#-shipped-080` links and read the hash
   plus the heading it resolves to.
5. `console` / `errors` (the console part of this page is flow 5's subject).

## Result — the section order, by rendered position

| Order | Heading | Rendered top (px) |
| ---: | :--- | ---: |
| 1 | **In development** | 551 |
| 2 | **In the queue** | 2,057 |
| 3 | **Planned** | 2,939 |
| 4 | **Shipped releases** | 3,963 |
| — | *footer headings (Product / Project / Connect)* | 11,103 |

Future work comes first, in the approved order, and the archive follows it. The
page states the rule in its own copy, above the first section:

> This page is built from `ROADMAP.md` in the repository: the site reads that file
> every time it is built … **What is being built next comes first. The shipped
> release history follows it, newest first.**

## Result — the archive is newest-first

`Shipped (0.9.2)` → `0.8.4` → `0.8.1` → `0.8.0` → `0.7.15` → `0.7.14` → `0.7.13` →
`0.7.12` → `0.7.10` → `0.7.9` → `0.7.8` → `0.7.7` → `0.7.6` → `0.7.5` → `0.7.0` →
**`Shipped — earlier releases (pre-0.7.0)`** (the versionless archive heading),
rendered from 3,963 px to 11,103 px.

The repository file is not in that order — it writes `0.8.0` before `0.8.1`, and it
has four `## ✅ Shipped (…)` sections *above* the future work. The page reorders and
the file does not, which is the property being asserted: **the page renders its own
parse, not the file's chronology.**

There is no "Next up" group on the page because `ROADMAP.md` currently carries none
(the file has In development / In the queue / Planned). The page renders the groups
the file has, in the spec's order; adding a `## 🎯 Next up` section to the file
would add it to the page with no site change.

## Result — the repaired anchors resolve

The file carried four dead `#-next-up-080` anchors. They now point at
`#-shipped-080`, and that target exists:

```json
{ "hash": "#-shipped-080", "targetId": "-shipped-080", "targetText": "Shipped (0.8.0)" }
```

All four in-page links on the page are `#-shipped-080`, and the heading renders.

## Screenshots

- [`../screenshots/04-roadmap-future-first-1440.jpg`](../screenshots/04-roadmap-future-first-1440.jpg)
  — the top of the page: the "built from ROADMAP.md" statement, then
  `In development` as the first section.
