# 04: Declared Scale

**What to build:** The site has one written design authority and one machine check behind it. The
document declares the type, spacing, radius, colour, elevation and motion values that pages may use;
every value the current page uses comes from that declaration; and a test fails, naming the offending
value, when a page reaches outside it. This replaces per-section judgement calls with something a
review can point at.

**Type:** chore

**Blocked by:** 02

**Seams:** The design-scale test — the declared document parsed against every value the site uses.
Catches an off-scale font size, radius or spacing step, and a value that arrives without a
declaration. Misses taste: whether the declared scale produces a good page.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/165
**Tracker state:** in_progress
**Status:** in_progress

- [ ] A design authority document exists with the expected sections: overview, colour, typography,
      layout, elevation and depth, shapes, components, and do's and don'ts.
- [ ] It declares a type scale, a spacing scale, a radius set, the colour tokens for both themes and a
      motion duration set.
- [ ] Every value the current page uses resolves to a declared value; no ad-hoc size, spacing or
      radius remains in page markup or stylesheet.
- [ ] The test fails with the offending value and its location named when a page uses an off-scale
      value; verified by introducing one.
- [ ] Both themes resolve from the declared colour tokens, and switching theme changes no value that
      the document does not declare.
- [ ] The repository's agent instructions name the design authority document as binding for site
      changes.
