# 0004: Showcase surfaces are live replicas, not screenshots

**Status:** Accepted
**Date:** 2026-11-28

## Context

The marketing site showed the product with four captured PNGs. By the time of this decision they were two releases stale: their accent colour was a purple that no longer exists, the window geometry was a size the app no longer opens at, one carried a watermark from a library the app stopped using that way, and one published the maintainer's own machine — folder names and a `/Users/…` path — on a public page. Refreshing them is not reproducible here: `tauri-driver` cannot drive a WKWebView app on macOS, so no scripted capture path exists on the platform the maintainer works on, and the only automated capture runs on Linux at 1× with software rendering and no window chrome. Every previous "refresh" was a hand-capture followed by `cp`.

## Decision

The site's showcase surfaces are live **Demo Replicas** rendered in the page — a guided tour of the application's screens, a scroll-driven feature timeline, and the emphasised feature section. A screenshot remains only where a component cannot go: the README gallery and the social preview image. Where the application uses a library to draw something on screen (the schema visualizer's React Flow layout), the replica uses the same library over demo data, so what the visitor sees is the software's rendering rather than an illustration of it.

## Consequences

The showcase cannot go stale independently of the app, and the class of disclosure that put a maintainer's home directory on the front page is closed by construction rather than by cropping. The site gains a second product surface to maintain: the replica is a few thousand lines against the app's ~25,000, and every tour panel is a fidelity claim that can be wrong. It also costs JavaScript the page would not otherwise need, which is why it is one island with lazily loaded panels and a hard bytes budget, and why the mobile layout is the same replica in a compact form rather than a picture — a static image would have meant keeping the stale, personal-data screenshot on the viewport most visitors arrive from.
