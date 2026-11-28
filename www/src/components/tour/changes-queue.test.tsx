// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { TOUR_STOPS, stopById } from "./stops";
import { columnReadOnlyReason, tableReadOnlyReason } from "../hero/demoData";

/**
 * The Changes stop, driven the way a visitor drives it: edit a cell, look at the
 * queue, revert, commit.
 *
 * This is the demonstration of how the application protects data, so the seam is
 * behaviour rather than rendering: an edit that does not stage, a queue entry
 * that disagrees with the grid after a revert, a column the application would
 * refuse that accepts an edit here, and a commit affordance with no outcome.
 * The rule the ticket calls the point of the stop is the refusal: a primary key
 * — or any other column with no writable identity — is refused *with the reason
 * on screen*, because a replica that lets you edit it teaches the wrong rule.
 *
 * Nothing here claims a database: the copy assertions are part of the same
 * behaviour, since a demo that says "written" is the same defect as a demo that
 * writes.
 *
 * The suite does not run with Vitest globals, so each test unmounts explicitly.
 */
afterEach(cleanup);

const stop = stopById("explorer");
const changesStop = stopById("changes");

const tourNav = () => screen.getByRole("navigation", { name: "Guided tour" });
/**
 * Switch stops, and wait for the panel that switch shows.
 *
 * Only the first painted stop's panel is in the island's chunk; every other one
 * is a separate chunk fetched on first display (`hero/panels/index.ts`).
 */
const goTo = async (label: string) => {
  fireEvent.click(within(tourNav()).getByRole("button", { name: label }));
  await waitForPanelToLoad();
};

const explorerGrid = () => screen.getByRole("grid", { name: "users data" });
const queue = () => screen.getByRole("region", { name: `${changesStop.label} panel` });

/** The row of `users` whose `name` column reads this, and its cells. */
function userRow(name: string): HTMLElement[] {
  const grid = explorerGrid();
  const row = within(grid)
    .getAllByRole("row")
    .find((candidate) => candidate.textContent?.includes(name));
  if (!row) throw new Error(`the demo grid shows no row containing "${name}"`);
  return within(row).getAllByRole("gridcell");
}

/** An edit made the way a visitor makes it: double-click, type, Enter. */
function editCell(cell: HTMLElement, value: string) {
  fireEvent.doubleClick(cell);
  const editor = within(cell).getByRole("textbox");
  fireEvent.change(editor, { target: { value } });
  fireEvent.keyDown(editor, { key: "Enter" });
}

const openQueue = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Open the changes queue" }));
  await waitForPanelToLoad();
};

const closeQueue = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Close the changes queue" }));
  await waitForPanelToLoad();
};

/** The pending marker the grid draws on a cell that is waiting to be applied. */
const pendingMarkers = () =>
  explorerGrid().querySelectorAll('[title="Staged change, waiting to be applied"]');

describe("the data says which columns the application refuses to edit", () => {
  it("refuses a primary key, and says which column and why", () => {
    const id = columnReadOnlyReason({ name: "id", data_type: "int4", is_pk: true });
    const name = columnReadOnlyReason({ name: "name", data_type: "text" });

    expect(name, "an ordinary column is editable").toBeNull();
    expect(id, "a primary key is editable").not.toBeNull();
    expect(id).toMatch(/primary key/i);
    expect(id).toContain("id");
  });

  it("refuses a view, because a view has no row identity to write back to", () => {
    expect(tableReadOnlyReason("users"), "a table is editable").toBeNull();
    expect(tableReadOnlyReason("order_summary")).toMatch(/view/i);
    expect(tableReadOnlyReason("order_summary")).toMatch(/row identity/i);
  });
});

describe("an edit is staged, and the queue shows what it would change", () => {
  it("shows the previous and the new value as distinguishable values, not one value twice", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    editCell(userRow("Ada Lovelace")[1], "Ada L.");

    // Staged, not written: the grid shows the pending value and marks it.
    expect(within(explorerGrid()).getByText("Ada L.")).toBeTruthy();
    expect(pendingMarkers(), "the grid marks the staged cell").toHaveLength(1);

    await openQueue();
    const card = within(queue()).getByRole("listitem");
    expect(within(card).getByText("was")).toBeTruthy();
    expect(within(card).getByText("now")).toBeTruthy();
    expect(within(card).getByText("Ada Lovelace")).toBeTruthy();
    expect(within(card).getByText("Ada L.")).toBeTruthy();
    // The queue names the object it would touch, so the entry is not anonymous.
    expect(within(card).getByText(/users\.name/)).toBeTruthy();
  });

  it("says a staged edit is not written, so the demo never claims a database write", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    expect(within(screen.getByRole("region", { name: `${stop.label} panel` })).getByText(/stage an edit/i)).toBeTruthy();

    editCell(userRow("Grace Hopper")[1], "Grace H.");
    await openQueue();
    expect(within(queue()).getByText(/no database is contacted/i)).toBeTruthy();
  });
});

describe("a staged edit can be taken back, and the grid follows", () => {
  it("reverts the queue entry and leaves the grid showing the stored value", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    editCell(userRow("Grace Hopper")[1], "Grace H.");

    await openQueue();
    fireEvent.click(within(queue()).getByRole("button", { name: /revert/i }));

    // The queue is empty again, and says so rather than leaving a stale card.
    expect(within(queue()).queryByText("Grace H.")).toBeNull();
    expect(within(queue()).getByText(/nothing is staged/i)).toBeTruthy();

    // Back in the grid the visitor sees the value the row actually holds, and no
    // pending marker: accepting the revert and the grid agree.
    await closeQueue();
    expect(within(explorerGrid()).queryByText("Grace H.")).toBeNull();
    expect(within(explorerGrid()).getByText("Grace Hopper")).toBeTruthy();
    expect(pendingMarkers(), "a reverted change is still marked as pending").toHaveLength(0);
  });
});

describe("committing reports what happened", () => {
  it("reports the outcome, keeps the new value and clears the pending marker", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    editCell(userRow("Ada Lovelace")[1], "Ada L.");

    await openQueue();
    fireEvent.click(within(queue()).getByRole("button", { name: /apply/i }));

    const outcome = within(queue()).getByRole("status");
    expect(outcome.textContent).toMatch(/applied 1 change/i);
    // The demo has no database, and the outcome must not imply one was contacted.
    expect(outcome.textContent).toMatch(/no database|not sent|replica has none/i);

    await closeQueue();
    expect(within(explorerGrid()).getByText("Ada L.")).toBeTruthy();
    expect(pendingMarkers(), "a committed change is still marked as pending").toHaveLength(0);
  });
});

describe("a column the application would refuse is refused here, with the reason", () => {
  it("refuses to edit the primary key, and shows why", async () => {
    render(<TourIsland />);
    await goTo(stop.label);

    const idCell = userRow("Ada Lovelace")[0];
    expect(idCell.getAttribute("aria-readonly"), "the primary key is not marked read-only").toBe(
      "true",
    );

    fireEvent.doubleClick(idCell);
    expect(within(idCell).queryByRole("textbox"), "the primary key opened an editor").toBeNull();
    const reason = screen.getByRole("status");
    expect(reason.textContent).toMatch(/primary key/i);

    // Pressing Enter on the focused cell refuses the same way, so the rule is
    // not a mouse-only one.
    fireEvent.click(idCell);
    fireEvent.keyDown(idCell, { key: "Enter" });
    expect(within(idCell).queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/primary key/i);

    // And nothing was staged behind the visitor's back.
    await openQueue();
    expect(within(queue()).getByText(/nothing is staged/i)).toBeTruthy();
  });

  it("does not carry a refusal over to another table's grid", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    fireEvent.doubleClick(userRow("Ada Lovelace")[0]);
    expect(screen.getByRole("status").textContent).toMatch(/primary key/i);

    fireEvent.click(
      within(screen.getByRole("tree", { name: "Demo schema tables" })).getByRole("treeitem", {
        name: "products",
      }),
    );

    expect(screen.queryByRole("status"), "a refusal followed the visitor to another table").toBeNull();
    const products = screen.getByRole("grid", { name: "products data" });
    const cell = within(products)
      .getAllByRole("gridcell")
      .find((candidate) => candidate.textContent === "Wireless Mouse");
    fireEvent.doubleClick(cell as HTMLElement);
    expect(within(cell as HTMLElement).getByRole("textbox"))
      .toBeTruthy();
  });

  it("refuses a view's cells, naming the reason a view cannot be edited", async () => {
    render(<TourIsland />);
    await goTo(stop.label);
    fireEvent.click(
      within(screen.getByRole("tree", { name: "Demo schema tables" })).getByRole("treeitem", {
        name: "order_summary",
      }),
    );

    const view = screen.getByRole("grid", { name: "order_summary data" });
    const cell = within(view).getAllByRole("gridcell")[0];
    fireEvent.doubleClick(cell);

    expect(within(cell).queryByRole("textbox")).toBeNull();
    const reason = screen.getByRole("status");
    expect(reason.textContent).toMatch(/view/i);
    expect(reason.textContent).toMatch(/row identity/i);
  });
});

describe("the queue is opened and closed from the tab bar, and a keyboard can use it", () => {
  it("toggles from the tab bar, reports its state, and takes the keyboard with it", async () => {
    render(<TourIsland />);
    await goTo(stop.label);

    const toggle = screen.getByRole("button", { name: "Open the changes queue" });
    // The control is a native button, so it is in the sequential focus order and
    // Enter/Space activate it without a handler of ours standing in for one.
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("tabindex")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("changes-queue");

    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    await waitForPanelToLoad();

    // The queue is what the tab bar says it controls, and the keyboard is now
    // inside it rather than back at the top of the document.
    expect(queue().id).toBe("changes-queue");
    expect(document.activeElement, "opening the queue dropped the keyboard").toBe(queue());

    const close = screen.getByRole("button", { name: "Close the changes queue" });
    expect(close.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(close);
    await waitForPanelToLoad();

    expect(screen.queryByRole("region", { name: `${changesStop.label} panel` })).toBeNull();
    expect(screen.getByRole("region", { name: `${stop.label} panel` })).toBeTruthy();
  });
});

describe("the tour still walks every stop with the queue in it", () => {
  it("keeps the changes stop in the tour's own order", () => {
    expect(TOUR_STOPS.map((candidate) => candidate.id)).toContain("changes");
    expect(changesStop.caption).toMatch(/apply/i);
  });
});
