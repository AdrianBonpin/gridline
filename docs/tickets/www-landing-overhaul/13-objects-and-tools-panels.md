# 13: Objects and Tools panels

**What to build:** The two screens the demonstration currently cannot show. The objects stop lists real
object types — functions, triggers, sequences, enums, extensions — and the object-type control actually
switches between them, with the detail view following. The tools stop shows the backup, restore and
sync surfaces instead of a note saying they are not part of the demo. Anything that genuinely cannot
behave inside a replica is removed rather than rendered inert.

**Type:** feature

**Blocked by:** 09

**Seams:** The tour island's behaviour. Catches a type control that renders but never changes the
list, a detail view showing a different object than the one selected, and a stub that survived. Misses
fidelity to the application's object detail layout.

**Tracker:** https://github.com/AdrianBonpin/gridline/issues/175
**Tracker state:** in_progress
**Status:** in_progress

- [ ] The object-type control switches between the object types the demo covers, and the list and
      detail view follow the selection.
- [ ] Selecting an object shows its own detail, including source or definition where the type has one.
- [ ] The tools stop presents backup, restore and database-to-database sync surfaces rather than a
      "not part of this demo" note.
- [ ] Panels share the same demo schema and connection identity as the rest of the tour.
- [ ] Every rendered control in both panels either works or is removed; none is inert.
- [ ] Both panels are reachable by keyboard and their contents are announced sensibly.
