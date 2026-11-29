# 16: Browser flows and budget evidence

**What to build:** The evidence that the finished page behaves, in a real browser, the way the spec
says it does. The five opted-in flows are run against a preview build — full content with scripts
disabled, every tour stop rendering, the emphasised build changing with the platform and the Intel
switch working, the roadmap rendering future-first, and a clean console on every page — and the
performance numbers are measured against the budgets rather than assumed.

**Type:** test

**Blocked by:** 03, 05, 06, 07, 08, 09, 14, 15

**Seams:** The browser flows themselves, plus the measured payload and rendering numbers. Catches a
hydration failure, a runtime exception, a layout that collapses at a narrow width, scroll jank from
the pinned section, and a budget overrun. Misses engines the run did not exercise, and anything
requiring a real database.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/177
**Tracker state:** in_progress
**Status:** in_progress

- [x] All five flows pass against a preview build: full content with scripts disabled, every tour stop
      rendering, the emphasised build changing with an emulated platform including the Intel switch,
      the roadmap rendering future-first, and a clean console on every page.
- [ ] First-party JavaScript at first interaction, total JavaScript for a visitor who completes the
      tour, the largest lazily loaded panel, LCP and CLS are measured and recorded, each inside the
      spec's budget.
- [x] Any number that is worse than the baseline is reported with its cause, and any budget overrun is
      either fixed or escalated to the user rather than accepted silently.
- [x] The flows are recorded where the next maintainer can re-run them, with the exact steps and the
      viewport widths used.
- [x] The results are recorded in the ticket outcome, naming engine and viewport per flow.
- [x] No new remote origin and no new third-party runtime script is introduced; the existing analytics
      script is unchanged.
- [x] The flows run against a preview build during review and are not wired as a gated CI job, and the
      recorded instructions say so.
