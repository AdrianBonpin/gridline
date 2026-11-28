# 09: Tour spine

**What to build:** The hero stops being a picture and becomes a walkable demonstration of the
application. A visitor can step through the tour's stops — home and connections, explorer, queries,
objects, the visualizer, tools — each showing its panel with a caption, with a scripted next stop
visible at each moment and free clicking inside the current stop. Controls that cannot do anything in
a replica are removed rather than rendered inert, selection state belongs to the tab it was made in,
and on a narrow screen the same tour works in a compact layout instead of degrading to an image.

**Type:** feature

**Blocked by:** 05

**Seams:** The tour island's behaviour driven through the affordances a visitor uses. Catches a stop
that does not render, a next step that points at nothing, a control that renders but does nothing, and
selection state that leaks between tabs. Misses fidelity to the real application, which the
panel-specific tickets judge.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/170
**Tracker state:** in_progress
**Status:** in_progress

- [ ] Every stop can be reached and renders its own panel with its caption; the scripted next stop is
      visible at each moment.
- [ ] Clicking inside the current stop works: tabs open and close, the tree expands, the view
      switches, and the visitor is never forced to follow the script.
- [ ] Each panel lives in its own module, so a later ticket can change one panel without editing
      another.
- [ ] The stop list is data: adding, removing or reordering a stop is an edit to that data, not a
      change to the tour's layout.
- [ ] Row selection, active cell and tab state belong to the tab they were made in and do not leak
      when the visitor switches tabs.
- [ ] On a narrow viewport the tour is usable in a compact layout, and no server-rendered island markup
      is shipped to a viewport where it will never hydrate.
- [ ] Controls that cannot behave within the replica are removed rather than rendered inert, and no
      rendered control lacks a handler.
- [ ] The hero's first-paint content is present with scripts blocked, per the visibility rule.
