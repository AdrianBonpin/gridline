# 05: Page shell and voice

**What to build:** The frame the new page lives in. Navigation and footer address the new structure,
the footer's sign-off becomes tea rather than coffee, sections sit in the approved order with their
anchors still working without scripts, each section renders from its own module so a later change
touches one section only, and every description the site publishes about itself — the default page
description, the structured data and the social-preview tagline — says the same thing.

**Type:** feature

**Blocked by:** 04

**Seams:** The built-HTML contract over the home page. Catches a missing or duplicated section, an
anchor that no longer resolves, a stale tagline surviving in one of the three places it is written,
and a section that is not independently replaceable. Misses visual quality.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/166
**Tracker state:** in_progress
**Status:** in_progress

- [ ] Navigation and footer offer only destinations that exist; the roadmap destination is present.
- [ ] The footer sign-off is tea-related and the support link's glyph matches; no coffee wording or
      coffee glyph remains anywhere on the site.
- [ ] Sections appear in the approved order and every existing in-page anchor resolves with scripts
      blocked.
- [ ] Each section is rendered from its own module, so a later ticket can replace one section without
      editing another.
- [ ] The default page description, the structured-data descriptions and the social-preview tagline
      state the same product claim, and regenerating the preview image reflects it.
- [ ] A returning visitor's theme choice still persists and is applied before first paint.
- [ ] Heading levels are hierarchical — one top-level heading per page, sections beneath it, no level
      skipped — so the page is indexed in the order it reads.
