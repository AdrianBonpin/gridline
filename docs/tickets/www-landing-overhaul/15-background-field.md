# 15: Background Field

**What to build:** A decorative particle field behind the page that makes the surface feel alive
without ever competing with it. It runs one loop, caps its own cost, pauses when it is off screen or
the tab is hidden, offers a single static frame when motion is reduced, and carries no information —
so if it never loads, nothing is lost.

**Type:** feature

**Blocked by:** 03, 05

**Seams:** The browser flow and the measured payload. Catches a field that keeps running off screen or
under reduced motion, a field that tanks scroll responsiveness, and a field that lowers text
contrast. Misses behaviour on specific old GPU and driver combinations, which no automated check here
can cover.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/171
**Tracker state:** in_progress
**Status:** in_progress

- [ ] A decorative field renders behind the page content and is absent from the reading order and the
      accessibility tree.
- [ ] It pauses when off screen and when the tab is hidden, and does not run a loop under reduced
      motion — one static frame instead.
- [ ] It never sits behind body text as a glow and never reduces the contrast of text above it, in
      either theme.
- [ ] Its cost stays inside the page's JavaScript budget and it does not block first paint or inflate
      layout shift.
- [ ] If its script fails or is blocked, the page is unaffected.
- [ ] It respects the declared motion values rather than inventing its own durations.
