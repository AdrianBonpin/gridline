# 14: Feature showcase and timeline

**What to build:** One clear argument and one guided sequence. The page states the no-paywall,
no-limits argument once and proves it with the story that best demonstrates it — running a query,
editing a cell, seeing the change staged — while the other capabilities appear as expanded detail
rather than an identical grid of cards. Then a pinned scroll sequence walks through those features
step by step, with each step's panel and caption present in the served page, degrading to a readable
stack when motion is unavailable. The stale screenshots leave the site.

**Type:** feature

**Blocked by:** 03, 09, 11

**Seams:** The built-HTML contract for the showcase and timeline panels, plus the browser flow for the
pinned sequence. Catches a timeline whose steps only exist after a script, a panel that scroll-hijacks
the page elsewhere, and a pinned section that traps keyboard users. Misses whether the sequence reads
compellingly.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/176
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The no-paywall, no-limits argument is stated once, and the anchor feature is presented as its
      evidence rather than as one card among equals.
- [ ] The other capabilities appear as expanded detail under the anchor, not as an identical card grid.
- [ ] The timeline is a pinned sequence whose every step is present in the served HTML, with a caption
      per step.
- [ ] With reduced motion, or with scripts blocked, the timeline is a readable ordered stack and every
      step's content is present.
- [ ] The pinned section never traps the visitor: keyboard and page scrolling both continue past it,
      and no other section hijacks scroll.
- [ ] No retired screenshot remains in the site's assets, no page references one, and the unreferenced
      large image in the public assets is deleted.
- [ ] The timeline's panels reuse the tour's panels rather than duplicating them.
- [ ] The repository's agent instructions no longer describe the site as a set of screenshots.
