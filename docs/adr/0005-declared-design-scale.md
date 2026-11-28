# 0005: The site declares its design scale and a test enforces it

**Status:** Accepted
**Date:** 2026-11-28

## Context

The website's design rules existed only as Tailwind classes chosen per section. That is survivable for one page built once and is not survivable for a page that changes every release: the same "small label" was 11px here and 12px there, radii ranged across four values with no rule, and the redesign's acceptance criteria were phrased as taste ("looks better"), which cannot be reviewed or regressed. The design guidance the overhaul follows is a catalog of anti-patterns rather than a system to build from, and it is explicit that the right values depend on the project.

## Decision

`www/DESIGN.md` is the site's design authority. It declares a **Declared Scale** — type, spacing, radius, colour and motion duration — in the eight sections the methodology expects (overview, colour, typography, layout, elevation and depth, shapes, components, do's and don'ts), and a test in the site's suite fails when a page uses a value outside it. The catalog's findings become written acceptance items in the spec of each redesign rather than a checklist consulted from memory.

## Consequences

Design drift becomes a failing test with a file name in the message, which is the same treatment the repository already gives its release version and its packaged webview policy. Adding a legitimate new value now costs a deliberate edit to `DESIGN.md`, which is the point, and occasionally irritating when a one-off genuinely needs a one-off. The test can only police values it can see — inline styles, utility classes and CSS custom properties — so taste, layout quality and hierarchy remain a reviewer's job.
