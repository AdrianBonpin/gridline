// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import TourIsland from "./TourIsland";
import { waitForPanelToLoad } from "./panelLoad";
import { TOUR_STOPS } from "./stops";
import { demoConnections } from "../hero/demoData";
import { demoObjects, objectTypeLabels, objectTypes } from "../hero/demoObjects";

/**
 * The two screens the demonstration could not show: Objects and Tools.
 *
 * Ticket 13's seams, driven the way a visitor drives them:
 *
 * - the object-type control switches the list **and** the detail, so a control
 *   that filters one and not the other fails here;
 * - selecting an object shows *that* object's own detail, including the source
 *   or definition its type has, asserted on the content the type is
 *   distinctive for (a function body, an enum's labels, a sequence's current
 *   value);
 * - the tools stop offers backup, restore and sync surfaces that differ from
 *   each other and plan against the demo's own connections;
 * - every control in both panels is a named native control a keyboard can
 *   reach, and the selection is announced.
 *
 * What this file cannot see: whether a panel looks like the application. That
 * is a review, against `desktop/src/components/db-viewer/objects/ObjectDetail.tsx`
 * and the Tools pages. The inert-control guarantee is the other half and lives
 * in `TourIsland.test.tsx`, which walks every stop.
 */
afterEach(cleanup);

/**
 * Switch stops the way a visitor does, and wait for the panel.
 *
 * Only the first painted stop's panel is in the island's chunk; every other one,
 * these two included, is fetched when its stop is first shown
 * (`hero/panels/index.ts`). So the panel is not in the DOM on the line after the
 * click, and every test here starts by waiting for the tour's own pending state
 * to go away — the same thing the visitor waits for.
 */
const goToStop = async (label: string) => {
  const stop = TOUR_STOPS.find((candidate) => candidate.label === label);
  if (!stop) throw new Error(`the Guided Tour has no "${label}" stop`);
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Guided tour" })).getByRole("button", {
      name: stop.label,
    }),
  );
  await waitForPanelToLoad();
};

const panelNamed = (name: string) => screen.getByRole("region", { name });

const TYPE_LABEL = "Object type";

describe("the objects stop switches type, list and detail together", () => {
  it("follows the object-type control in both the list and the detail", async () => {
    render(<TourIsland />);
    await goToStop("Objects");
    const panel = panelNamed("Objects panel");
    const type = within(panel).getByRole("combobox", { name: TYPE_LABEL });

    // Every type the demo covers is offered, and the first one is showing.
    expect((type as HTMLSelectElement).options).toHaveLength(objectTypes.length);
    expect(
      within(panel).getByRole("list", { name: `${objectTypeLabels.functions} in the demo` }),
    ).toBeTruthy();
    const detail = () => within(panel).getByRole("group", { name: "Object detail" });
    expect(detail().textContent).toContain("get_user_orders");

    for (const value of objectTypes) {
      fireEvent.change(type, { target: { value } });
      // The list is the type's list...
      expect(
        within(panel).getByRole("list", { name: `${objectTypeLabels[value]} in the demo` }),
      ).toBeTruthy();
      // ...and the detail followed it, instead of keeping the previous type's object.
      expect(
        detail().textContent,
        `the detail did not follow the type control to ${value}`,
      ).toContain(demoObjects[value][0].name);
    }
  });

  it("shows each object's own detail, including the source or definition its type has", async () => {
    render(<TourIsland />);
    await goToStop("Objects");
    const panel = panelNamed("Objects panel");
    const type = within(panel).getByRole("combobox", { name: TYPE_LABEL });
    const detail = () => within(panel).getByRole("group", { name: "Object detail" });

    const show = (objectType: string, name: string, expected: string[]) => {
      fireEvent.change(type, { target: { value: objectType } });
      fireEvent.click(within(panel).getByRole("button", { name }));
      const shown = detail().textContent ?? "";
      for (const needle of expected) {
        expect(shown, `the ${objectType} detail is missing "${needle}"`).toContain(needle);
      }
    };

    // A function: its returns/language/kind/schema, its arguments and its body.
    show("functions", "get_user_orders", [
      "Signature",
      "SETOF orders",
      "plpgsql",
      "Function",
      "Arguments",
      "uid",
      "int4",
      "Source",
      "RETURN QUERY",
      "ORDER BY created_at DESC",
    ]);

    // A second function replaces the first: the detail is the selected object's.
    show("functions", "total_spent", ["numeric", "COALESCE(SUM(total", "status <> 'cancelled'"]);
    expect(detail().textContent).not.toContain("RETURN QUERY");

    // A trigger: its table, event and timing, and its definition.
    show("triggers", "set_updated_at", [
      "Details",
      "public.users",
      "UPDATE",
      "BEFORE ROW",
      "ENABLED",
      "Definition",
      "CREATE TRIGGER",
    ]);

    // A sequence: its current value and the other values the application shows.
    show("sequences", "orders_id_seq", [
      "Sequence Values",
      "Current Value",
      "Increment",
      "Min / Max",
      "9223372036854775807",
      "Cycle",
    ]);
    expect(detail().textContent).toContain("6");

    // An enum: its schema and every label, in order.
    show("enums", "user_role", ["Details", "public", "Values", "3 labels"]);
    const labels = within(detail())
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(labels).toHaveLength(3);
    for (const [index, label] of ["admin", "editor", "viewer"].entries()) {
      expect(labels[index]).toContain(label);
    }

    // An extension: its version, schema and comment.
    show("extensions", "pg_stat_statements", [
      "Extension",
      "Version",
      "1.10",
      "public",
      "track execution statistics",
    ]);
  });

  it("announces the selection and labels the list it came from", async () => {
    render(<TourIsland />);
    await goToStop("Objects");
    const panel = panelNamed("Objects panel");

    const list = within(panel).getByRole("list", {
      name: `${objectTypeLabels.functions} in the demo`,
    });
    expect(
      within(list).getByRole("button", { name: "get_user_orders" }).getAttribute("aria-current"),
    ).toBe("true");

    // The detail is a focusable scroll region, and the selection is announced.
    const detail = within(panel).getByRole("group", { name: "Object detail" });
    expect(detail.getAttribute("tabindex")).toBe("0");

    const status = within(panel).getByRole("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toContain("get_user_orders");

    fireEvent.click(within(list).getByRole("button", { name: "total_spent" }));
    expect(within(panel).getByRole("status").textContent).toContain("total_spent");
    expect(
      within(list).getByRole("button", { name: "total_spent" }).getAttribute("aria-current"),
    ).toBe("true");
  });

  it("filters the list it is showing, and says so when nothing matches", async () => {
    render(<TourIsland />);
    await goToStop("Objects");
    const panel = panelNamed("Objects panel");
    const list = within(panel).getByRole("list");

    fireEvent.click(within(panel).getByRole("button", { name: "Search objects" }));
    fireEvent.change(within(panel).getByRole("textbox", { name: "Filter objects" }), {
      target: { value: "nothing-matches" },
    });

    expect(within(list).queryByRole("button", { name: "get_user_orders" })).toBeNull();
    expect(within(list).getByText(/no object matches/i)).toBeTruthy();
  });
});

describe("the tools stop is a surface, not a note", () => {
  it("offers backup, restore and sync, each with its own options", async () => {
    render(<TourIsland />);
    await goToStop("Tools");
    const panel = panelNamed("Tools panel");
    const tool = within(panel).getByRole("combobox", { name: "Tool" });

    // Backup: a format, a file it would write, a schema and the ownership option.
    expect(within(panel).getByRole("combobox", { name: "Format" })).toBeTruthy();
    expect(within(panel).getByText("Output file")).toBeTruthy();
    expect(within(panel).getByRole("combobox", { name: "Schema" })).toBeTruthy();
    expect(within(panel).getByRole("checkbox", { name: "No owner" })).toBeTruthy();
    expect(within(panel).queryByRole("checkbox", { name: "Clean the target first" })).toBeNull();

    // Restore: the file it reads, the same format/scope, and the clean option.
    fireEvent.change(tool, { target: { value: "restore" } });
    expect(within(panel).getByText("Backup file")).toBeTruthy();
    expect(within(panel).getByRole("combobox", { name: "Format" })).toBeTruthy();
    expect(within(panel).getByRole("checkbox", { name: "Clean the target first" })).toBeTruthy();
    expect(within(panel).queryByRole("checkbox", { name: "No owner" })).toBeNull();

    // Sync: two connections and the flow between them, and no file format —
    // the application passes pg_dump's archive straight to pg_restore.
    fireEvent.change(tool, { target: { value: "sync" } });
    expect(within(panel).getByRole("combobox", { name: "Source" })).toBeTruthy();
    expect(within(panel).getByRole("combobox", { name: "Target" })).toBeTruthy();
    expect(within(panel).getByText("Flow")).toBeTruthy();
    expect(within(panel).queryByRole("combobox", { name: "Format" })).toBeNull();

    // Nothing on this stop says the tool is outside the demo, or shows a
    // disabled Start button in place of a surface.
    expect(within(panel).queryByText(/not part of this demo/i)).toBeNull();
    expect(within(panel).queryByRole("button", { name: /start/i })).toBeNull();
  });

  it("plans against the demo connections the rest of the tour shows", async () => {
    render(<TourIsland />);
    await goToStop("Tools");
    const panel = panelNamed("Tools panel");
    const source = demoConnections.find((connection) => connection.name === "shop production");
    const target = demoConnections.find((connection) => connection.name === "shop staging");
    expect(source, "the demo has no `shop production` connection").toBeTruthy();
    expect(target, "the demo has no `shop staging` connection").toBeTruthy();

    const command = () => within(panel).getByRole("group", { name: "Command" }).textContent ?? "";

    // Backup names its own connection, and the options reach the command.
    expect(command()).toContain(`${source?.host}:5432/${source?.database}`);
    expect(command()).toContain("--schema=public");
    fireEvent.change(within(panel).getByRole("combobox", { name: "Format" }), {
      target: { value: "plain" },
    });
    expect(command()).toContain("--format=plain");

    // Sync copies one demo connection into the other.
    fireEvent.change(within(panel).getByRole("combobox", { name: "Tool" }), {
      target: { value: "sync" },
    });
    expect(command()).toContain(source?.host as string);
    expect(command()).toContain(target?.host as string);
    expect(command()).toContain("pg_restore");
    expect(command()).toContain("--clean --if-exists");

    // Choosing a different target is a real choice: the command follows it.
    const other = demoConnections.filter(
      (connection) => connection.db_type === "postgresql" && connection.id !== source?.id,
    );
    const next = other.find((connection) => connection.id !== target?.id);
    if (next) {
      fireEvent.change(within(panel).getByRole("combobox", { name: "Target" }), {
        target: { value: next.id },
      });
      expect(command()).toContain(next.host);
    }
  });

  it("keeps the plain-SQL restore honest instead of rendering a clean option that cannot work", async () => {
    render(<TourIsland />);
    await goToStop("Tools");
    const panel = panelNamed("Tools panel");

    fireEvent.change(within(panel).getByRole("combobox", { name: "Tool" }), {
      target: { value: "restore" },
    });
    expect(within(panel).getByRole("checkbox", { name: "Clean the target first" })).toBeTruthy();

    fireEvent.change(within(panel).getByRole("combobox", { name: "Format" }), {
      target: { value: "plain" },
    });
    // Plain SQL cannot drop before create, so the control is gone rather than
    // disabled, and the reason is on screen.
    expect(within(panel).queryByRole("checkbox", { name: "Clean the target first" })).toBeNull();
    expect(within(panel).getByText(/cannot drop objects before/i)).toBeTruthy();
    expect(within(panel).getByRole("group", { name: "Command" }).textContent).toContain("psql");
  });

  it("announces the plan it would run", async () => {
    render(<TourIsland />);
    await goToStop("Tools");
    const panel = panelNamed("Tools panel");

    const status = () => within(panel).getByRole("status").textContent ?? "";
    expect(status()).toContain("shop production");

    fireEvent.change(within(panel).getByRole("combobox", { name: "Tool" }), {
      target: { value: "sync" },
    });
    expect(status()).toContain("shop staging");
  });
});

describe("both panels are reachable by keyboard", () => {
  for (const label of ["Objects", "Tools"]) {
    it(`every control the ${label} panel renders is a named, tabbable native control`, async () => {
      render(<TourIsland />);
      await goToStop(label);
      const panel = panelNamed(`${label} panel`);

      const controls = Array.from(
        panel.querySelectorAll<HTMLElement>("button, select, input, textarea"),
      );
      expect(controls.length, `the ${label} panel renders no control`).toBeGreaterThan(0);

      for (const control of controls) {
        expect(
          control.hasAttribute("disabled"),
          `<${control.tagName.toLowerCase()}> is rendered disabled, which is an inert control`,
        ).toBe(false);
        expect(
          control.tabIndex,
          `<${control.tagName.toLowerCase()}> "${control.getAttribute("aria-label") ?? control.textContent}" is not in the tab order`,
        ).toBeGreaterThanOrEqual(0);

        const named =
          (control.getAttribute("aria-label") ?? "").trim() ||
          ((control as HTMLInputElement).labels?.[0]?.textContent ?? "").trim() ||
          (control.textContent ?? "").trim();
        expect(
          named,
          `<${control.tagName.toLowerCase()}> has no accessible name`,
        ).not.toBe("");
      }
    });
  }
});
