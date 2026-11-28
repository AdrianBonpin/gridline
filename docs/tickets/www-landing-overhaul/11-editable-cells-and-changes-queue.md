# 11: Editable cells and Changes Queue

**What to build:** The demonstration of how Gridline protects data. A visitor edits a cell in the demo
grid, sees the pending change appear in the changes queue with the old and new values distinguishable,
reverts it if they want, and reaches a commit affordance that reports what happened. A column that the
application would refuse to edit is refused here too, so the replica teaches the real rule.

**Type:** feature

**Blocked by:** 09

**Seams:** The tour island's behaviour. Catches an edit that does not stage, a queue entry that
disagrees with the grid after a revert, a read-only column that accepts an edit, and a commit
affordance with no outcome. Misses real transaction semantics.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/173
**Tracker state:** in_progress
**Status:** in_progress

- [ ] Editing a cell stages a pending change that appears in the changes queue with the previous and
      new values distinguishable.
- [ ] The pending change can be reverted, and after reverting the grid cell and the queue agree.
- [ ] A commit affordance reports an outcome and clears the committed pending marker.
- [ ] Editing a primary-key or otherwise read-only column is refused, with the reason visible.
- [ ] The queue can be opened and closed from the tab bar and is reachable by keyboard.
- [ ] Editing does not claim to have written to a real database.
