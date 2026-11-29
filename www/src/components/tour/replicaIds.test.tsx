// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { type ComponentType } from "react";
import ExplorerPanel from "../hero/panels/ExplorerPanel";
import QueryPanel from "../hero/panels/QueryPanel";
import ChangesPanel from "../hero/panels/ChangesPanel";
import { useWorkspace } from "./workspace";
import type { PanelProps } from "./types";

/**
 * Every panel that renders the tab bar honours the `replicaId` it is given.
 *
 * A page shows more than one replica: the hero's is interactive, and the feature
 * timeline renders the same panel components once at build time. The tab bar's
 * Changes control names the queue region by id (`aria-controls`), so two replicas
 * sharing that id point at each other's region — one decision for two panels.
 * `replicaId` is how a replica that is not the tour's own prefixes its ids; a
 * panel that drops the prop takes the tour's id with it.
 *
 * The tour passes no `replicaId`, so the hydrated replica keeps the plain
 * `changes-queue` id its keyboard path is asserted on
 * (`changes-queue.test.tsx`, `ReplicaWindow.tsx` → `PanelSlot`).
 */
afterEach(cleanup);

/** The three panels that render a tab bar: the ones a `replicaId` reaches. */
const PANELS_WITH_A_TAB_BAR: ReadonlyArray<[string, ComponentType<PanelProps>]> = [
  ["Explorer", ExplorerPanel],
  ["Query editor", QueryPanel],
  ["Changes", ChangesPanel],
];

function Harness({ Panel, replicaId }: { Panel: ComponentType<PanelProps>; replicaId?: string }) {
  const workspace = useWorkspace();
  return <Panel workspace={workspace} onSelectStop={() => {}} replicaId={replicaId} />;
}

const renderPanel = (Panel: ComponentType<PanelProps>, replicaId?: string) =>
  render(<Harness Panel={Panel} replicaId={replicaId} />);

/** The queue control's `aria-controls`, from the tab bar the panel renders. */
const queueTarget = () =>
  screen.getByRole("button", { name: /the changes queue/i }).getAttribute("aria-controls");

describe("a replica that states its own id", () => {
  for (const [label, Panel] of PANELS_WITH_A_TAB_BAR) {
    it(`prefixes the ${label} panel's queue ids with it`, () => {
      renderPanel(Panel, "timeline-explorer");

      expect(queueTarget()).toBe("timeline-explorer-changes-queue");
      // No region claims the tour's id, so nothing else on the page can be the
      // target of this control.
      expect(document.getElementById("changes-queue")).toBeNull();
    });
  }

  it("points the changes panel's control at its own region, which is the region it renders", () => {
    renderPanel(ChangesPanel, "timeline-changes");

    const target = queueTarget();
    expect(target).toBe("timeline-changes-changes-queue");
    expect(document.getElementById(target ?? "")?.getAttribute("role")).toBe("region");
  });

  it("keys two replicas apart, so one control cannot name the other's region", () => {
    const { container } = render(
      <>
        <Harness Panel={ExplorerPanel} replicaId="timeline-explorer" />
        <Harness Panel={ExplorerPanel} replicaId="timeline-query" />
      </>,
    );
    const controls = Array.from(container.querySelectorAll('[aria-controls$="changes-queue"]')).map(
      (element) => element.getAttribute("aria-controls"),
    );
    expect(controls).toHaveLength(2);
    expect(new Set(controls).size, `two controls name the same queue region: ${controls.join(", ")}`).toBe(2);
  });
});

describe("the tour's own replica", () => {
  for (const [label, Panel] of PANELS_WITH_A_TAB_BAR) {
    it(`keeps the plain changes-queue id in the ${label} panel when no id is given`, () => {
      renderPanel(Panel);

      expect(queueTarget()).toBe("changes-queue");
    });
  }
});
