# 10: Query editor honesty

**What to build:** The demo's editor tells the truth. Today any query — including one that would drop a
table — returns the same five rows after a fake delay, which makes the most prominent part of the
demonstration a lie. After this ticket the demo's own query produces its documented result, anything
else produces an explicit statement that it is not part of the demo, and the query text reads as code
rather than as a plain form field.

**Type:** feature

**Blocked by:** 09

**Seams:** The tour island's behaviour. Catches a run affordance that ignores its input, a result whose
shape does not match the query's projection, and a pending state indistinguishable from a finished
one. Misses real SQL semantics, which a replica cannot have.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/172
**Tracker state:** in_progress
**Status:** in_progress

- [ ] Running the demo's documented query produces its documented result, with columns matching that
      query's projection.
- [ ] Running any other statement produces an explicit "not part of this demo" outcome, never a canned
      result, and never something that looks like a successful destructive statement.
- [ ] The editor shows the text with code presentation — line structure and visible structure — so it
      reads as the application's editor rather than a form field.
- [ ] Progress and result states are visually distinguishable, and the run affordance cannot be
      triggered twice into an inconsistent state.
- [ ] Nothing about the panel claims to have executed against a real database.
