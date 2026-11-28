# 02: Site test harness and CI gate

**What to build:** The site's content is tested where it lives and by the job that must pass before a
merge. Today the site's few tests never run in CI, the desktop suite owns assertions about site files
by path, and component-level testing of the interactive island is impossible because the site has no
DOM test environment. After this ticket a contributor runs one command, CI fails on a broken site
invariant, and the island can be tested through the affordances a visitor uses.

**Type:** chore

**Blocked by:** None (can start immediately)

**Seams:** The site suite itself as executed by the required checks job. Catches a data invariant or a
rendered-content regression that the author never ran locally, and — by moving the four landing
assertions out of the desktop suite — a rule that silently stopped being enforced. Misses anything
needing a real browser, which is the opted-in flow ticket's job.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/163
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The required checks job runs the site suite and fails when a site data invariant is broken;
      verified by mutating one invariant and observing the failure.
- [ ] Component tests for a React island run in the same suite with a DOM environment, proven by a
      test that renders a component and asserts on visible output.
- [ ] The four landing-page assertions in the desktop suite no longer live there, the rule they
      enforced today is enforced from the site's suite instead, and the desktop suite still passes in
      full.
- [ ] Both lockfiles are updated together for any new dependency, and the advisory audit passes.
- [ ] One documented command runs the whole site suite from the repository root.
- [ ] The repository's agent instructions state that the site suite runs in the required checks job.
