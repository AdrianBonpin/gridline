// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { REPLICA_NAV, TOUR_STOPS, stopById } from "./stops";
import { RAIL_ITEMS } from "../hero/ReplicaRail";
import { demoQueries } from "../hero/demoData";
import type { TourStop } from "./types";

/**
 * The Guided Tour, driven the way a visitor drives it: through the controls on
 * screen.
 *
 * These are the seams ticket 09 owns — a stop that does not render, a control
 * that renders but does nothing, selection state that leaks between tabs, and a
 * panel that keeps a dead control around. Fidelity to the application inside a
 * panel is not judged here; the panel tickets own that.
 *
 * The chrome the tour keeps is deliberately small: one description per stop and
 * one dot per stop to pick it with. There is no counter, no "Next:" and no
 * "Previous stop" any more — the tour walks itself forward and the visitor
 * interrupts it whenever they like (`advance.test.tsx` owns that half). What is
 * judged here is that a stop is reachable, renders its panel, and says what the
 * visitor is looking at.
 *
 * The suite does not run with Vitest globals, so Testing Library cannot register
 * its own auto-cleanup — each test unmounts explicitly.
 */
afterEach(cleanup);

const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });

/**
 * Switch stops the way a visitor does, and wait for the panel.
 *
 * Only the first painted stop's panel is in the island's chunk; every other one
 * is fetched when its stop is shown (`hero/panels/index.ts`), so the panel is not
 * in the DOM on the line after the click. Waiting for it is the tour's own
 * pending state going away — the same thing the visitor waits for.
 */
const goToStop = async (stop: TourStop) => {
  fireEvent.click(within(tourNav()).getByRole("button", { name: stop.label }));
  await waitForPanelToLoad();
};

/** Press a control that changes the current panel, and wait for that panel. */
const pressAndSettle = async (element: HTMLElement) => {
  fireEvent.click(element);
  await waitForPanelToLoad();
};

const panelOf = (stop: TourStop) => screen.getByRole("region", { name: `${stop.label} panel` });

/**
 * The rail's label for a stop: the application's, which for the query stop is
 * "Queries" where the tour's own picker says "Query editor".
 */
const railLabelOf = (id: TourStop["id"]) => {
  const item = RAIL_ITEMS.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`the replica's rail offers no "${id}" destination`);
  return item.label;
};

const stopAt = (index: number): TourStop => {
  const stop = TOUR_STOPS[index];
  if (!stop) throw new Error(`there is no tour stop at index ${index}`);
  return stop;
};

describe("the guided tour is data, and every stop in it is walkable", () => {
  it("has a stop list long enough to be a tour, each with an id, a label and a caption", () => {
    expect(TOUR_STOPS.length).toBeGreaterThanOrEqual(7);
    for (const stop of TOUR_STOPS) {
      expect(stop.id, "a stop has no id").toBeTruthy();
      expect(stop.label.length, `stop ${stop.id} has no label`).toBeGreaterThan(0);
      expect(stop.caption.length, `stop ${stop.id} has no caption`).toBeGreaterThan(20);
      expect(stop.panel, `stop ${stop.id} names no panel`).toBeTruthy();
    }
    // The order is the data's order, and every id is unique.
    expect(new Set(TOUR_STOPS.map((stop) => stop.id)).size).toBe(TOUR_STOPS.length);
  });

  it("starts on the first stop with its description, and no counter or step controls", () => {
    render(<TourIsland />);
    const first = stopAt(0);
    expect(panelOf(first)).toBeTruthy();
    expect(screen.getByText(first.caption)).toBeTruthy();

    // The chrome that read as a wizard and not as a product demo: a position
    // counter and a scripted "next step" button. Both are gone.
    expect(screen.queryByText(/Stop \d+ of \d+/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Next:/ })).toBeNull();
    expect(screen.queryByText("Previous stop")).toBeNull();

    // What replaced them: the description above, one dot per stop to pick it
    // with (each named for a reader), and the visitor's control over the walk.
    const current = within(tourNav())
      .getAllByRole("button")
      .filter((dot) => dot.getAttribute("aria-current") === "step");
    expect(current, "the stop picker does not say which stop is current").toHaveLength(1);
    expect(current[0].getAttribute("aria-label")).toBe(first.label);
    expect(within(tourNav()).getAllByRole("button")).toHaveLength(TOUR_STOPS.length);
    expect(screen.getByRole("button", { name: "Pause tour" })).toBeTruthy();
  });

  for (const stop of TOUR_STOPS) {
    it(`reaches "${stop.label}" and renders its own panel and its own description`, async () => {
      render(<TourIsland />);
      await goToStop(stop);

      expect(panelOf(stop)).toBeTruthy();
      expect(screen.getAllByRole("region"), "two panels are rendered at once").toHaveLength(1);
      expect(screen.getByText(stop.caption)).toBeTruthy();
      expect(screen.queryByText(/Stop \d+ of \d+/)).toBeNull();

      // Every other stop's description is still one hover away, and it is served
      // rather than fetched: the picker's dots carry it as their tooltip.
      for (const candidate of TOUR_STOPS) {
        const dot = within(tourNav()).getByRole("button", { name: candidate.label });
        expect(dot.getAttribute("title"), `the "${candidate.label}" dot has no description`).toBe(
          candidate.caption,
        );
      }
    });
  }

  it("gives the visitor every stop, in any order, from the picker", async () => {
    render(<TourIsland />);
    for (const stop of [stopAt(TOUR_STOPS.length - 1), stopAt(2), stopAt(0), stopAt(4)]) {
      await goToStop(stop);
      expect(panelOf(stop)).toBeTruthy();
      expect(screen.getByText(stop.caption)).toBeTruthy();
    }
  });

  /**
   * The rail is the app's, so it is drawn on every DB-viewer stop and on none of
   * Home's (in `App.tsx`, Home is the whole window). The walk therefore starts from
   * a stop that has a rail, and Home is reached from the rail like any other
   * destination — which is what returns the visitor to a rail-less Home.
   */
  for (const id of REPLICA_NAV) {
    it(`is not a slideshow: the rail's "${stopById(id).label}" switches the view`, async () => {
      render(<TourIsland />);
      await goToStop(stopAt(1));

      const rail = screen.getByRole("navigation", { name: "Demo replica navigation" });
      expect(REPLICA_NAV.length, "the rail offers no destination").toBeGreaterThan(1);
      await pressAndSettle(within(rail).getByRole("button", { name: railLabelOf(id) }));
      expect(panelOf(stopById(id))).toBeTruthy();
    });
  }
});

describe("clicking inside the current stop works", () => {
  it("opens a table from the tree as a tab and closes it again", async () => {
    render(<TourIsland />);
    const explorer = stopAt(1);
    await goToStop(explorer);

    const tree = screen.getByRole("tree", { name: "Demo schema tables" });
    fireEvent.click(within(tree).getByRole("treeitem", { name: "products" }));

    const tabs = screen.getByRole("tablist", { name: "Open tabs" });
    expect(within(tabs).getByRole("tab", { name: "products" })).toBeTruthy();
    expect(screen.getByRole("grid", { name: "products data" })).toBeTruthy();

    fireEvent.click(within(tabs).getByRole("button", { name: "Close products" }));
    expect(within(tabs).queryByRole("tab", { name: "products" })).toBeNull();
  });

  it("expands a table in the tree to show its columns", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(1));

    const tree = screen.getByRole("tree", { name: "Demo schema tables" });
    expect(within(tree).queryByText("created_at")).toBeNull();

    fireEvent.click(within(tree).getByRole("button", { name: "Expand users" }));
    expect(within(tree).getByText("created_at")).toBeTruthy();

    fireEvent.click(within(tree).getByRole("button", { name: "Collapse users" }));
    expect(within(tree).queryByText("created_at")).toBeNull();
  });

  it("sorts a table by a column, and sorts it back", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(1));

    const grid = screen.getByRole("grid", { name: "users data" });
    const firstRowName = () => within(grid).getAllByRole("row")[1].textContent ?? "";

    expect(firstRowName()).toContain("Ada Lovelace");

    // Ascending, descending, and a third press back to the stored order — the
    // sort is real, so "Ada" still leads an ascending sort by name while the
    // descending one is headed by the last name alphabetically.
    fireEvent.click(within(grid).getByRole("button", { name: "Sort by name" }));
    expect(firstRowName()).toContain("Ada Lovelace");
    fireEvent.click(within(grid).getByRole("button", { name: "Sort by name" }));
    expect(firstRowName()).toContain("Tim Berners-Lee");
    fireEvent.click(within(grid).getByRole("button", { name: "Sort by name" }));
    expect(firstRowName()).toContain("Ada Lovelace");
  });

  it("switches the object type, so the type control is not a picture of one", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(5));

    const panel = panelOf(stopAt(5));
    const type = screen.getByRole("combobox", { name: "Object type" });
    expect(within(panel).getByRole("button", { name: "get_user_orders" })).toBeTruthy();

    fireEvent.change(type, { target: { value: "sequences" } });
    expect(within(panel).getByRole("button", { name: "users_id_seq" })).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "get_user_orders" })).toBeNull();

    fireEvent.change(type, { target: { value: "enums" } });
    expect(within(panel).getByRole("button", { name: "user_role" })).toBeTruthy();
  });

  it("runs the query it was given, and says so when the demo cannot answer it", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(2));

    const editor = screen.getByRole("textbox", { name: "SQL query" });
    const run = screen.getByRole("button", { name: "Run query" });

    // A query the demo has an answer for: the row count matches the demo data.
    // The replica answers after a beat, so the result is awaited rather than
    // assumed to be there on the next line.
    const known = demoQueries[0];
    fireEvent.change(editor, { target: { value: known.sql } });
    fireEvent.click(run);
    const result = await screen.findByRole("grid", { name: "Query result" });
    expect(within(result).getAllByRole("row").length - 1).toBe(known.result.rows.length);

    // Anything else is reported as not part of the demo instead of answered.
    fireEvent.change(editor, { target: { value: "SELECT * FROM payroll;" } });
    fireEvent.click(run);
    expect(await screen.findByText(/not part of this demo/i)).toBeTruthy();
    expect(screen.queryByRole("grid", { name: "Query result" })).toBeNull();
  });
});

describe("state belongs to the tab it was made in", () => {
  it("keeps row selection and the active cell with their tab", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(1));

    const users = screen.getByRole("grid", { name: "users data" });
    const usersRows = within(users).getAllByRole("row");
    fireEvent.click(within(usersRows[1]).getByRole("checkbox"));
    fireEvent.click(within(usersRows[1]).getAllByRole("gridcell")[1]);

    expect(usersRows[1].getAttribute("aria-selected")).toBe("true");
    expect(users.querySelectorAll('[data-active="true"]')).toHaveLength(1);

    // Open a second table: it starts with no selection and no active cell.
    fireEvent.click(
      within(screen.getByRole("tree", { name: "Demo schema tables" })).getByRole("treeitem", {
        name: "orders",
      }),
    );
    const orders = screen.getByRole("grid", { name: "orders data" });
    expect(within(orders).getAllByRole("row")[1].getAttribute("aria-selected")).toBe("false");
    expect(orders.querySelectorAll('[data-active="true"]')).toHaveLength(0);

    // Return to the first tab: its state is still there, unchanged.
    fireEvent.click(
      within(screen.getByRole("tablist", { name: "Open tabs" })).getByRole("tab", {
        name: "users",
      }),
    );
    const usersAgain = screen.getByRole("grid", { name: "users data" });
    expect(within(usersAgain).getAllByRole("row")[1].getAttribute("aria-selected")).toBe("true");
    expect(usersAgain.querySelectorAll('[data-active="true"]')).toHaveLength(1);
  });
});

describe("an edit is staged, visible in the queue, and applied on commit", () => {
  it("stages a cell edit, shows it in the changes queue and applies it", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(1));

    const grid = screen.getByRole("grid", { name: "users data" });
    const cell = within(grid)
      .getAllByRole("gridcell")
      .find((candidate) => candidate.textContent === "Ada Lovelace");
    expect(cell, "the demo grid no longer shows the `users` rows").toBeDefined();

    fireEvent.doubleClick(cell as HTMLElement);
    const editor = within(cell as HTMLElement).getByRole("textbox");
    fireEvent.change(editor, { target: { value: "Ada L." } });
    fireEvent.keyDown(editor, { key: "Enter" });

    // Staged, not committed: the grid shows the pending value.
    expect(within(grid).getByText("Ada L.")).toBeTruthy();

    // The tab bar says there is something waiting, and the queue shows what.
    await pressAndSettle(screen.getByRole("button", { name: "Open the changes queue" }));
    const panel = panelOf(stopAt(3));
    expect(within(panel).getByText("Ada L.")).toBeTruthy();
    expect(within(panel).getByText("Ada Lovelace")).toBeTruthy();

    fireEvent.click(within(panel).getByRole("button", { name: /apply/i }));
    expect(within(panel).getByText(/applied/i)).toBeTruthy();
  });

  it("reverts a staged edit without applying it", async () => {
    render(<TourIsland />);
    await goToStop(stopAt(1));

    const grid = screen.getByRole("grid", { name: "users data" });
    const cell = within(grid)
      .getAllByRole("gridcell")
      .find((candidate) => candidate.textContent === "Grace Hopper");
    fireEvent.doubleClick(cell as HTMLElement);
    fireEvent.change(within(cell as HTMLElement).getByRole("textbox"), {
      target: { value: "Grace H." },
    });
    fireEvent.keyDown(within(cell as HTMLElement).getByRole("textbox"), { key: "Enter" });

    await pressAndSettle(screen.getByRole("button", { name: "Open the changes queue" }));
    const panel = panelOf(stopAt(3));
    fireEvent.click(within(panel).getByRole("button", { name: /revert/i }));
    expect(within(panel).queryByText("Grace H.")).toBeNull();
  });
});

/**
 * The rule the ticket calls the defect: a control renders, and doing it does
 * nothing. Rather than a hand-written list that rots, every interactive
 * element the panel renders is activated in a fresh render, and the visitor's
 * view has to change. A control that names the *current* state (the stop you
 * are on, the tab you are in) is the one reviewable exception: it is a
 * position, not an action.
 */
function interactiveControls(container: HTMLElement): HTMLElement[] {
  const selector =
    'button, select, textarea, input, [role="treeitem"], [role="gridcell"]';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter((element) => {
    if (element.hasAttribute("disabled")) return false;
    if (element.getAttribute("aria-disabled") === "true") return false;
    if (element.getAttribute("aria-current")) return false;
    if (element.getAttribute("aria-selected") === "true") return false;
    if (element.closest("[hidden]")) return false;
    return true;
  });
}

function snapshot(container: HTMLElement): string {
  const fields = Array.from(container.querySelectorAll<HTMLInputElement>("input, textarea, select"))
    .map((field) => `${field.tagName}:${field.value}:${field.checked ?? ""}`)
    .join("|");
  return `${container.innerHTML}||${fields}`;
}

function describeControl(element: HTMLElement): string {
  return `<${element.tagName.toLowerCase()}> "${element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 40) ?? ""}"`;
}

function activate(element: HTMLElement): void {
  if (element.tagName === "SELECT") {
    const select = element as HTMLSelectElement;
    const alternative = Array.from(select.options).find((option) => option.value !== select.value);
    expect(alternative, "a select renders with no second option to choose").toBeDefined();
    fireEvent.change(select, { target: { value: alternative?.value } });
    return;
  }
  if (element.tagName === "TEXTAREA") {
    fireEvent.change(element, { target: { value: "SELECT 1;" } });
    return;
  }
  if (element.tagName === "INPUT") {
    const input = element as HTMLInputElement;
    if (input.type === "checkbox" || input.type === "radio") {
      fireEvent.click(input);
    } else {
      fireEvent.change(input, { target: { value: "demo" } });
    }
    return;
  }
  fireEvent.click(element);
}

describe("no rendered control is inert", () => {
  /**
   * One fresh island per control, so a stop with a grid costs hundreds of
   * renders. Under the file parallelism of the whole suite that is minutes of
   * CPU on a small machine, and the default five-second budget is a coin flip
   * rather than a judgement about the code — the assertion itself is cheap.
   */
  const PER_STOP_BUDGET_MS = 30_000;

  for (const stop of TOUR_STOPS) {
    it(
      `every control the "${stop.label}" stop renders changes what the visitor sees`,
      async () => {
        const first = render(<TourIsland />);
        await goToStop(stop);
        const discovered = interactiveControls(first.container).length;
        expect(discovered, `the ${stop.label} stop renders no control at all`).toBeGreaterThan(0);
        first.unmount();

        for (let index = 0; index < discovered; index += 1) {
          const view = render(<TourIsland />);
          await goToStop(stop);
          const control = interactiveControls(view.container)[index];
          const before = snapshot(view.container);

          expect(() => activate(control), `${describeControl(control)} throws when used`).not.toThrow();

          expect(
            snapshot(view.container),
            `${describeControl(control)} in the ${stop.label} stop is rendered but does nothing`,
          ).not.toBe(before);
          view.unmount();
        }
      },
      PER_STOP_BUDGET_MS,
    );
  }
});
