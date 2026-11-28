# 12: Schema visualizer panel

**What to build:** The diagram visitors are shown is the diagram the application draws. The visualizer
stop renders the demo schema using the same libraries the application uses for layout and rendering,
with relationships and column membership visible, and its code arrives only when the panel is
displayed so the hero stays light.

**Type:** feature

**Blocked by:** 09

**Seams:** The tour island's behaviour plus a measured payload check. Catches a hand-drawn diagram
diverging from the application's, a panel that fails to render its schema, and a panel that loads with
the hero. Misses visual parity with the shipping application, which only manual comparison can judge.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/174
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The panel renders the demo schema with relationships and column membership legible, using the
      application's own diagram libraries rather than a fixed drawing.
- [ ] The panel's code is fetched only when the panel is displayed, verified by measuring what the
      hero loads before any interaction.
- [ ] The diagram survives a narrow viewport without clipping or overlap.
- [ ] No captured image is used to stand in for the diagram.
- [ ] The panel's data comes from the same demo schema the other panels use, so the tour cannot show
      two different schemas.
- [ ] Any new dependency updates both lockfiles together and passes the advisory audit.
