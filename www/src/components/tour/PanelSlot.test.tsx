// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import PanelSlot from "../hero/panels/PanelSlot";
import { EAGER_PANEL_IDS, PANELS } from "../hero/panels";
import { useWorkspace } from "./workspace";
import type { PanelProps, PanelSource } from "./types";

/**
 * The lazy seam itself: the pending state, and what a chunk that never arrives
 * costs.
 *
 * These are the two things a panel cannot arrange for itself, and the two a
 * visitor notices first when a panel is fetched on demand instead of shipped:
 *
 * - **While the chunk is in flight** the panel is not there. A blank box is
 *   indistinguishable from a broken page, so the seam shows a `role="status"`
 *   that says which panel is loading, inside the panel's place in the layout.
 * - **When the chunk fails** the failure must cost the panel, not the island. An
 *   error thrown while loading a panel is caught by the boundary; without one
 *   React would tear the whole Guided Tour down, so the assertion that the rest of
 *   the tour is still on screen is the whole point of the file. The retry has to
 *   actually fetch again: React caches a rejected `lazy` forever, so a retry that
 *   reused it would fail instantly and for good.
 *
 * The tour's own suites (`TourIsland.test.tsx`, `changes-queue.test.tsx`,
 * `QueryStop.test.tsx`) keep proving every stop renders its panel with its
 * controls; this file proves the seam between them behaves.
 */
afterEach(cleanup);

/** A panel that is not a demo panel: it says which version of itself rendered. */
const marker = (text: string): ComponentType<PanelProps> => {
  const Panel = () => <p data-testid="panel">{text}</p>;
  return Panel;
};

/** A loader whose outcome the test decides. */
function deferredLoader() {
  let resolveWith: (value: { default: ComponentType<PanelProps> }) => void = () => {};
  const load = vi.fn(
    () =>
      new Promise<{ default: ComponentType<PanelProps> }>((resolve) => {
        resolveWith = resolve;
      }),
  );
  return { load, resolve: (component: ComponentType<PanelProps>) => resolveWith({ default: component }) };
}

function TourShell({ source }: { source: PanelSource }) {
  const workspace = useWorkspace();
  return (
    <div>
      <p>the rest of the tour</p>
      <PanelSlot
        label="Explorer"
        source={source}
        workspace={workspace}
        onSelectStop={() => {}}
      />
    </div>
  );
}

const renderSlot = (source: PanelSource) => render(<TourShell source={source} />);

describe("a panel that is fetched on demand", () => {
  it("is the first painted stop's panel that is eager, and nothing else", () => {
    // The seam only earns its keep if the panel the page opens on is *not* behind
    // it: the served HTML has to be the real panel (`first-paint.test.ts`).
    expect(EAGER_PANEL_IDS).toEqual(["home"]);
    expect(PANELS.home.kind).toBe("eager");
    for (const id of ["explorer", "query", "changes", "visualizer", "objects", "tools"] as const) {
      expect(PANELS[id].kind, `${id} is in the initial payload again`).toBe("deferred");
    }
  });

  it("renders the eager panel directly, with no pending state and no fetch", () => {
    renderSlot({ kind: "eager", Component: () => <p data-testid="panel">eager</p> });

    // Nothing to wait for: this panel is in the island's chunk, and its markup is
    // already in the served HTML.
    expect(screen.getByTestId("panel").textContent).toBe("eager");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says what it is waiting for, accessibly, instead of showing an empty box", async () => {
    const { load } = deferredLoader();
    renderSlot({ kind: "deferred", load });

    const pending = screen.getByRole("status");
    expect(pending.textContent).toMatch(/loading explorer/i);
    expect(pending.getAttribute("data-panel-pending")).toBe("Explorer");
    // The rest of the tour is not waiting for it: the panel is one region of the
    // page, and the seam never takes the page with it.
    expect(screen.getByText("the rest of the tour")).toBeTruthy();
    expect(screen.queryByTestId("panel")).toBeNull();
  });

  it("replaces the pending state with the panel once the chunk arrives", async () => {
    const { load, resolve } = deferredLoader();
    renderSlot({ kind: "deferred", load });

    expect(screen.getByRole("status")).toBeTruthy();
    await act(async () => {
      resolve(marker("arrived"));
    });

    expect(screen.getByTestId("panel").textContent).toBe("arrived");
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("a chunk that does not arrive", () => {
  /** React reports a caught render error through `console.error`; that is expected here. */
  const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

  it("costs the panel, not the island", async () => {
    const spy = quiet();
    try {
      renderSlot({ kind: "deferred", load: () => Promise.reject(new Error("chunk 404")) });

      // The rejection arrives a microtask after the first render, so the pending
      // state is on screen first and the failure replaces it.
      const message = await screen.findByText(/explorer panel could not be loaded/i);
      const failure = message.closest("[data-panel-failed]");
      expect(failure, "the failure is not reported in the panel's own place").toBeTruthy();
      expect(failure?.getAttribute("role")).toBe("status");
      // The tour around it is untouched, which is what a missing boundary would
      // have destroyed…
      expect(screen.getByText("the rest of the tour")).toBeTruthy();
      // …and there is a way out rather than a dead end.
      expect(screen.getByRole("button", { name: /try again/i })).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  it("retries by fetching again, and shows the panel when the second attempt lands", async () => {
    const spy = quiet();
    try {
      // React caches a rejected `lazy` for good, so a retry that reused it would
      // never fetch anything: the second call is what proves the seam forgot it.
      const load = vi
        .fn<() => Promise<{ default: ComponentType<PanelProps> }>>()
        .mockRejectedValueOnce(new Error("chunk 404"))
        .mockResolvedValueOnce({ default: marker("second attempt") });
      renderSlot({ kind: "deferred", load });

      await screen.findByText(/explorer panel could not be loaded/i);
      expect(load).toHaveBeenCalledTimes(1);

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /try again/i }));
      });

      expect(load).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("panel").textContent).toBe("second attempt");
      expect(screen.queryByRole("status")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("shows the panel a new source names when the source changes mid-flight", async () => {
    const spy = quiet();
    try {
      const { load } = deferredLoader();
      const { rerender } = renderSlot({ kind: "deferred", load });
      // While the first source is still pending, a different source arrives and
      // resolves: the slot follows the source it was given. (This is *not* the
      // "a failure does not follow the visitor" guarantee — nothing here rejects.
      // That one is the replica's `key={stop.panel}`, judged at tour level in
      // `panel-failure.test.tsx`.)
      rerender(<TourShell source={{ kind: "deferred", load: () => Promise.resolve({ default: marker("next") }) }} />);

      expect(screen.queryByRole("status")?.getAttribute("data-panel-failed")).toBeNull();
      await act(async () => {});
      expect(screen.getByTestId("panel").textContent).toBe("next");
    } finally {
      spy.mockRestore();
    }
  });
});
