import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import ReplicaWindow from "../hero/ReplicaWindow";
import { TOUR_STOPS, nextStopOf, stopById } from "./stops";
import { useWorkspace } from "./workspace";
import type { StopId } from "./types";

/**
 * The Guided Tour.
 *
 * One React island owns the whole demonstration. This module is the tour's own
 * chrome, and it is deliberately small: **one description of the stop you are
 * looking at, and one dot per stop to pick it with.** The window's own rail, the
 * tab bar and every panel control work as they do in the application, so the
 * visitor can explore instead of being walked.
 *
 * The tour walks itself forward on a dwell (`STOP_DWELL_MS`), and it hands the
 * wheel over permanently the first time the visitor touches anything:
 *
 * - choosing a stop stops the walk, whether they chose it on a dot, in the
 *   replica's rail or through the tab bar;
 * - pressing, typing or scrolling inside the replica stops it too, so the stop a
 *   visitor is working in can never be swapped out from under them;
 * - the pause control is the accessible way to stop and restart it, and it is the
 *   WCAG 2.2.2 mechanism for content that moves on its own;
 * - `prefers-reduced-motion: reduce` means the tour never walks at all. It is the
 *   base state under that setting, not a special case: nothing moves, so there is
 *   nothing to pause and no control offering to stop what cannot start.
 *
 * A stop is data (`TOUR_STOPS`). Nothing here is written per stop, and adding,
 * removing or reordering one is an edit to that list.
 */

/**
 * How long a stop stays up before the tour moves on by itself.
 *
 * A dwell, not an animation: nothing moves, the panel changes. It is long enough
 * to read one description and try one thing in the replica, and short enough that
 * a visitor who does nothing still sees more than the stop the page opens on.
 * Declared as `dwell` in `www/DESIGN.md`'s motion set, which is where site
 * durations live, with the reasoning for the value.
 */
export const STOP_DWELL_MS = 8000;

/** The visitor's own motion setting, as the browser reports it. */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** What the visitor's system says about motion. jsdom has no `matchMedia`. */
function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION).matches
  );
}

/**
 * There is no server-side visitor and no server-side OS setting, so the served
 * markup carries the base state — moving — and the client corrects it after
 * hydration. Nothing is hidden in either state; only this one control's presence
 * differs, and it is a control over motion, not content.
 */
const serverPrefersNoReducedMotion = () => false;

function subscribeToReducedMotion(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * What a visitor does *inside* the replica: presses (a pointer event covers
 * mouse, touch and pen), types, scrolls.
 *
 * Hover is not on this list (a pointer resting over the hero is not engagement),
 * and neither is focus — the panels autofocus their own editors, so a focus rule
 * would stop the tour the first time a visitor asked for one.
 */
const ENGAGEMENT_EVENTS = ["pointerdown", "keydown", "wheel"] as const;

export default function TourIsland() {
  const first = TOUR_STOPS[0];
  const [stopId, setStopId] = useState<StopId>(first.id);
  /** Whether the tour may still walk itself forward. One-way until resumed. */
  const [walking, setWalking] = useState(true);
  const chrome = useRef<HTMLDivElement>(null);
  const workspace = useWorkspace();
  const reducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    serverPrefersNoReducedMotion,
  );
  const advancing = walking && !reducedMotion;
  const stop = stopById(stopId);

  /** The visitor picked this stop. That hands them the wheel for good. */
  const selectStop = (id: StopId) => {
    setWalking(false);
    setStopId(id);
  };

  // The query stop *is* the editor, so arriving there with a table tab in front
  // of the workspace would describe a panel the visitor cannot see. It applies to
  // every way of arriving — a dot, the rail, or the tour walking there — so it
  // lives on the stop rather than in the click that selected it.
  useEffect(() => {
    if (stopId === "query") workspace.focusQuery();
    // Deliberately keyed on the stop alone: `workspace` is a fresh object every
    // render (`useWorkspace` returns a literal), so depending on it would re-run
    // this on every keystroke and drag the query tab back in front of the visitor.
  }, [stopId]);

  // The dwell: one timer per stop, armed only while the tour may walk.
  useEffect(() => {
    if (!advancing) return;
    const next = nextStopOf(stopId);
    if (!next) return;
    const timer = setTimeout(() => setStopId(next.id), STOP_DWELL_MS);
    return () => clearTimeout(timer);
  }, [advancing, stopId]);

  // Engagement inside the island ends the walk. Captured at the island's root, so
  // it costs one listener per event rather than one per panel — and so it keeps
  // working in a panel that has not been written yet.
  useEffect(() => {
    const node = chrome.current;
    if (!node) return;
    const handOver = (event: Event) => {
      // The pause control is a control *over* the tour, not engagement with the
      // demo: its own click decides what happens next.
      const target = event.target;
      if (target instanceof Element && target.closest("[data-tour-advance]")) return;
      setWalking(false);
    };
    for (const type of ENGAGEMENT_EVENTS) {
      node.addEventListener(type, handOver, { capture: true, passive: true });
    }
    return () => {
      for (const type of ENGAGEMENT_EVENTS) {
        node.removeEventListener(type, handOver, { capture: true });
      }
    };
  }, []);

  return (
    <div className="text-left" ref={chrome}>
      {/* The window measures itself against this box: its shape is "at least
          16:9" — `min-height: calc(100cqw * 9 / 16)` on the frame (`ReplicaWindow`)
          — and `cqw` needs a container to resolve against. The box is exactly as
          wide as the frame, so the minimum height is the ratio of the frame's own
          width; the tour's chrome below is outside it, and the panels inside the
          frame declare their own container one level in. */}
      <div className="@container">
        <ReplicaWindow stopId={stopId} workspace={workspace} onSelectStop={selectStop} />
      </div>

      <div className="mt-6 flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
        {/* Announced, not moved to: a change of stop is a change of text, so a
            screen reader reads it without the tour taking the visitor's focus. */}
        <p aria-live="polite" className="max-w-2xl text-sm text-[var(--text-muted)]">
          {stop.caption}
        </p>

        {/*
          The two controls below are the tour's own chrome, and **both need a
          script**: the dots pick a stop and the pause button stops/restarts the
          dwell, and with no script neither has anything to do (the served stop is
          the one the page shows, and nothing advances). `data-tour-controls` marks
          the group so a `<noscript>` rule in `sections/HeroSection.astro` can
          remove it, exactly as the navigation removes its theme toggle: a control
          that provably cannot work is a false claim about the page, while the
          stop's description (the `<p aria-live>` above) and the replica itself are
          content and stay fully visible.
        */}
        <div data-tour-controls="" className="flex shrink-0 flex-wrap items-center gap-4">
          {/* One target per stop, 40×40 (`p-4` around an 8px dot): the dot stays
              the 8px mark the design draws, while the thing a thumb aims at is
              `p-4` of padding around it — 24×24 was the AA floor and no more.
              The group wraps rather than overflowing, so seven stops fit the
              width a phone gives them (7×40 + 6×4 = 304 of 342 at 390px). */}
          <nav aria-label="Guided tour" className="flex flex-wrap items-center gap-1">
            {TOUR_STOPS.map((candidate) => {
              const current = candidate.id === stopId;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  aria-label={candidate.label}
                  aria-current={current ? "step" : undefined}
                  title={candidate.caption}
                  onClick={() => selectStop(candidate.id)}
                  className="group rounded-full p-4"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-2 w-2 rounded-full transition-colors ${
                      current
                        ? "bg-[var(--accent-decoration)]"
                        : "bg-[var(--border)] group-hover:bg-[var(--text-subtle)]"
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {!reducedMotion && (
            <button
              type="button"
              data-tour-advance=""
              onClick={() => setWalking((current) => !current)}
              className="rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--surface-elevated)] hover:text-[var(--text)]"
            >
              {advancing ? "Pause tour" : "Resume tour"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
