# 07: FAQ rewrite

**What to build:** Answers a visitor can trust. The two most consequential current answers are wrong —
MySQL is described as still in development two releases after its full viewer shipped, while Redis is
the one that is connection-only — and the set omits the questions people actually ask before
installing: tunnels and certificates, managed providers, what happens when a restore fails. The
rewritten set is grouped, its structured data is generated from the same list, and every claim is
traceable to something the repository already states.

**Type:** feature

**Blocked by:** 05

**Seams:** The FAQ data contract and the built-HTML contract over the FAQ and its structured data.
Catches a stale or contradicted claim, structured data that disagrees with visible text, a duplicated
question and a shrinking set. Misses whether the claim itself is still true of the product, which only
the product can answer.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/168
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The FAQ states that MySQL and MariaDB are fully supported and that Redis browsing is not yet
      available; no answer contradicts the README.
- [ ] The set is grouped, covers at least the questions named in the spec, and every item has a
      question and an answer; the suite enforces the minimum count, uniqueness and non-emptiness.
- [ ] Structured data is generated from the same list, so a visible question and a crawled question
      cannot disagree.
- [ ] Every factual claim is traceable to a documented surface, and the ticket's outcome names where
      each one came from.
- [ ] Items open and close by keyboard and still work with scripts disabled.
- [ ] The structured-data check that already exists still passes against the new set.
