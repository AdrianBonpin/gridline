# 03: Content visible without JavaScript

**What to build:** A visitor whose scripts are blocked, fail, or never finish loading still sees the
whole page. Today the page's stylesheet hides the hero and every section until an animation library
loads, so a script failure leaves a blank page; the entrance animation must become an enhancement
applied to content that is already visible, and the animation runtime that hid it must go.

**Type:** bug

**Blocked by:** 02

**Seams:** The built-HTML contract — the served markup and stylesheet, with scripts blocked. Catches
content absent or invisible without a script, and a hiding rule reintroduced under a new name.
Misses whether the remaining animation looks good, which the browser flow ticket covers.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/164
**Tracker state:** in_progress
**Status:** in_progress

- [ ] With all scripts blocked, every section's text, every download offer and every FAQ answer is
      present and readable in the first painted frame.
- [ ] No stylesheet rule makes content invisible while waiting for a script; the safe default is the
      visible state and animation only ever transitions something already on screen.
- [ ] With motion enabled, the entrance choreography and scroll reveals still occur.
- [ ] The vendored animation runtime is deleted, the unused animation package dependency is removed
      from the site manifest, and nothing on the page loads a third-party animation library.
- [ ] The no-script workaround markup that exists only to undo the hiding rule is gone, because
      nothing needs undoing.
- [ ] Both lockfiles are consistent after the dependency removal and the advisory audit passes.
