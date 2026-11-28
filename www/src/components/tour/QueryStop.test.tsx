// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { stopById } from "./stops";
import { demoQueries } from "../hero/demoData";
import { QUERY_RUN_MS } from "./workspace";

/**
 * The query stop, driven the way a visitor drives it: walk the tour to the
 * editor, type a statement, press Run, read what comes back.
 *
 * What is under test is the *honesty* of that exchange, not SQL semantics: the
 * demo answers the statements it has documented, refuses everything else
 * instead of inventing rows, never lets a destructive statement look like it
 * succeeded, and cannot be run twice into a half-finished state. A deleted
 * answer, a canned grid behind any statement, a refusal rendered as a result,
 * or a run affordance that ignores its own pending state all fail here.
 *
 * The replica answers after a beat, so the suite advances that beat explicitly
 * with fake timers instead of sleeping through it.
 */
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const queryStop = stopById("query");

const queryPanel = () => screen.getByRole("region", { name: `${queryStop.label} panel` });
const editor = () => screen.getByRole("textbox", { name: "SQL query" }) as HTMLTextAreaElement;
const runControl = () => screen.getByRole("button", { name: "Run query" }) as HTMLButtonElement;
const resultGrid = () => screen.queryByRole("grid", { name: "Query result" });

/**
 * Walk the Guided Tour to the editor, as a visitor does.
 *
 * The editor's panel is its own chunk, fetched when the stop is first shown
 * (`hero/panels/index.ts`), so the walk waits for it instead of assuming the
 * panel is in the DOM on the next line.
 */
async function openQueryStop(): Promise<void> {
  render(<TourIsland />);
  const tour = screen.getByRole("navigation", { name: "Guided tour" });
  fireEvent.click(within(tour).getByRole("button", { name: queryStop.label }));
  await waitForPanelToLoad();
}

function load(sql: string): void {
  fireEvent.change(editor(), { target: { value: sql } });
}

/** Press Run. The answer is not there yet — the replica is still working. */
function pressRun(): void {
  fireEvent.click(runControl());
}

/** Let the replica finish the statement it accepted. */
function settle(): void {
  act(() => {
    vi.advanceTimersByTime(QUERY_RUN_MS);
  });
}

/** A statement, its answer, and the beat between them. */
function runStatement(sql: string): void {
  load(sql);
  pressRun();
  settle();
}

const dataRows = (grid: HTMLElement) => within(grid).getAllByRole("row").slice(1);
const headers = (grid: HTMLElement) => within(grid).getAllByRole("columnheader");

describe("the editor answers the statement it was given", () => {
  it("opens on the demo's documented query, ready to run", async () => {
    await openQueryStop();
    expect(editor().value).toBe(demoQueries[0].sql);
    expect(runControl().disabled).toBe(false);
  });

  it("answers the documented query with its documented columns and rows", async () => {
    await openQueryStop();
    const [documented] = demoQueries;
    pressRun();
    settle();

    const grid = resultGrid();
    expect(grid, "the documented query produced no result grid").not.toBeNull();

    // The projection is the query's: every documented column, in order, and
    // nothing else. A canned five-row answer fails on both counts.
    const rendered = headers(grid as HTMLElement).map((header) => header.textContent ?? "");
    expect(rendered).toHaveLength(documented.result.columns.length);
    documented.result.columns.forEach((column, index) => {
      expect(
        rendered[index].startsWith(column.name),
        `column ${index} is not "${column.name}" but "${rendered[index]}"`,
      ).toBe(true);
    });

    const rows = dataRows(grid as HTMLElement);
    expect(rows).toHaveLength(documented.result.rows.length);

    // The rows are the documented ones — including what the statement's
    // `WHERE` excludes, which no canned grid would get right.
    const text = rows.map((row) => row.textContent ?? "").join(" | ");
    for (const expected of ["Ada Lovelace", "Margaret Hamilton"]) {
      expect(text, `a documented admin row is missing from the answer`).toContain(expected);
    }
    for (const excluded of ["Grace Hopper", "Alan Turing"]) {
      expect(text, `a row the statement excludes is in the answer`).not.toContain(excluded);
    }
  });

  it("gives a second statement its own projection rather than the first one's", async () => {
    await openQueryStop();
    const documented = demoQueries[1];
    runStatement(documented.sql);

    const grid = resultGrid();
    expect(grid).not.toBeNull();
    expect(headers(grid as HTMLElement)).toHaveLength(documented.result.columns.length);
    expect(dataRows(grid as HTMLElement)).toHaveLength(documented.result.rows.length);
    // Ordered by the statement, so the most expensive product leads.
    expect(dataRows(grid as HTMLElement)[0].textContent).toContain("27\" Monitor");
  });
});

describe("a statement the demo cannot answer is refused, never answered", () => {
  it("refuses an unknown table and renders no rows at all", async () => {
    await openQueryStop();
    runStatement("SELECT * FROM payroll;");

    expect(within(queryPanel()).getByText(/not part of this demo/i)).toBeTruthy();
    expect(resultGrid(), "a refused statement still rendered a result grid").toBeNull();
    // The refusal names the statement it refused, so the visitor can see which
    // text was judged rather than guessed at.
    expect(
      within(queryPanel()).getByText("SELECT * FROM payroll;", { selector: "pre" }),
    ).toBeTruthy();
  });

  it("does not answer a query that merely resembles a documented one", async () => {
    await openQueryStop();
    // The demo documents `SELECT * FROM users WHERE role = 'admin';` — this is
    // not it, and the replica has no engine to answer it with.
    runStatement("SELECT * FROM users;");

    expect(within(queryPanel()).getByText(/not part of this demo/i)).toBeTruthy();
    expect(resultGrid()).toBeNull();
  });

  it("never lets a destructive statement look like it succeeded", async () => {
    await openQueryStop();
    runStatement("DROP TABLE users;");

    expect(within(queryPanel()).getByText(/not part of this demo/i)).toBeTruthy();
    expect(resultGrid(), "a DROP rendered a result grid").toBeNull();
    // It says what it did, which is nothing, rather than reporting an effect.
    expect(within(queryPanel()).getByText(/nothing here was changed/i)).toBeTruthy();

    // And the demo database is demonstrably intact: `users` still holds its rows.
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Guided tour" })).getByRole("button", {
        name: stopById("explorer").label,
      }),
    );
    await waitForPanelToLoad();
    const tree = screen.getByRole("tree", { name: "Demo schema tables" });
    fireEvent.click(within(tree).getByRole("treeitem", { name: "users" }));
    const users = screen.getByRole("grid", { name: "users data" });
    expect(within(users).getAllByRole("row").length - 1).toBe(8);
  });

  it("sees a destructive statement through a leading comment", async () => {
    await openQueryStop();
    runStatement("-- tidy up\nDROP TABLE users;");

    expect(within(queryPanel()).getByText(/not part of this demo/i)).toBeTruthy();
    expect(resultGrid()).toBeNull();
    expect(within(queryPanel()).getByText(/nothing here was changed/i)).toBeTruthy();
  });
});

describe("a run is a state of its own", () => {
  it("shows progress, then the result, and never both", async () => {
    await openQueryStop();
    pressRun();

    // Progress: a stated run in flight, no result yet.
    expect(screen.getByRole("status").textContent).toMatch(/running the statement/i);
    expect(resultGrid()).toBeNull();
    expect(screen.queryByText(/answered from the demo catalogue/i)).toBeNull();

    settle();

    // Result: the progress state is gone, and the answer says where it came from.
    expect(screen.queryByRole("status")?.textContent ?? "").not.toMatch(/running/i);
    expect(resultGrid()).not.toBeNull();
    expect(screen.getByText(/answered from the demo catalogue/i)).toBeTruthy();
  });

  it("cannot be run a second time while the first run is in flight", async () => {
    await openQueryStop();
    pressRun();

    expect(runControl().disabled, "the run control is still pressable while running").toBe(true);
    expect(vi.getTimerCount(), "one run is in flight").toBe(1);

    // A second press while pending is not a second run.
    fireEvent.click(runControl());
    expect(vi.getTimerCount(), "a second run was scheduled").toBe(1);

    settle();
    expect(resultGrid()).not.toBeNull();
    expect(runControl().disabled, "the run control stayed disabled after the run").toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("the statement reads as code, not as a form field", () => {
  it("numbers the lines of the statement and keeps the numbers with the text", async () => {
    await openQueryStop();

    const group = screen.getByRole("group", { name: "SQL editor" });
    const gutter = group.querySelector("pre");
    expect(gutter, "the editor renders no gutter for line numbers").not.toBeNull();
    // The documented query is one statement on one line, and the editor says so.
    expect(gutter?.textContent).toBe("1");
    expect(screen.getByText("1 line")).toBeTruthy();

    // Editing the statement renumbers it: the gutter is the text's structure,
    // not a decoration that happens to say "1".
    load("SELECT id\nFROM users\nWHERE role = 'admin'\nLIMIT 1;");
    expect(group.querySelector("pre")?.textContent).toBe("1\n2\n3\n4");
    expect(screen.getByText("4 lines")).toBeTruthy();
  });

  it("runs the statement with the keyboard shortcut the application uses", async () => {
    await openQueryStop();
    fireEvent.keyDown(editor(), { key: "Enter", metaKey: true });
    expect(screen.getByRole("status").textContent).toMatch(/running the statement/i);
    settle();
    expect(resultGrid()).not.toBeNull();
  });
});

describe("the panel claims nothing it did not do", () => {
  it("says it is the replica, with no database behind it", async () => {
    await openQueryStop();
    runStatement(demoQueries[0].sql);

    const panel = queryPanel();
    expect(within(panel).getByText(/demo replica/i).textContent).toMatch(/no database/i);
    // The answer is the demo catalogue's, and the panel says so.
    expect(within(panel).getByText(/answered from the demo catalogue/i)).toBeTruthy();
    expect(panel.textContent).not.toMatch(/queried the database|connected to|live database/i);
  });

  it("stops claiming an answer once the statement is edited", async () => {
    await openQueryStop();
    runStatement(demoQueries[0].sql);
    expect(screen.queryByText(/the statement you ran/i)).toBeNull();

    load("SELECT * FROM users;");
    // The grid on screen answers the statement that was run, and the panel says
    // the editor no longer holds it — an old answer is never presented as this
    // text's answer.
    expect(screen.getByText(/the statement you ran/i)).toBeTruthy();
  });
});
