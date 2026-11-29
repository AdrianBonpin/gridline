/**
 * The ids a replica's controls name, in one place.
 *
 * A page can show more than one replica: the hero's is interactive, and the
 * feature timeline renders the same panel components at build time. The tab
 * bar's Changes control names the queue region it toggles by id, so two replicas
 * must not claim the same one. `PanelProps.replicaId` is the distinguishing value
 * a replica is given; the tour's own replica passes nothing and keeps the plain
 * ids the keyboard paths are asserted on.
 *
 * Every panel that renders a `TabBar` reads the id from here, so the behaviour
 * cannot be complete for one panel and missing for the next.
 */
export const changesQueueIdOf = (replicaId?: string): string =>
  replicaId ? `${replicaId}-changes-queue` : "changes-queue";
