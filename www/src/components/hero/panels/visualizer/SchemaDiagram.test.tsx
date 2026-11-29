// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import VisualizerPanel from "../VisualizerPanel";
import SchemaDiagram from "./SchemaDiagram";
import { demoTables } from "../../demoData";
import { buildSchemaDiagram } from "./layout";
import { demoRelationships } from "./schema";
import { installLayoutEngine } from "./jsdomLayout";
import { parseStylesheetTokens } from "../../../../lib/designScale";
import { parseColour, relativeLuminance } from "../../../../lib/textContrast";
import type { Workspace } from "../../../tour/types";

/**
 * The replica's token layer, read from `www/` — the working directory every way
 * of running this suite uses (`bun run test` in `www/`, and the root's
 * `test:www`, which runs the same script through `--filter`). `builtSite.ts` is
 * not usable here: it resolves `www/` from `import.meta.url`, which is not a file
 * URL under the jsdom environment.
 */
const REPLICA_CSS = readFileSync(join(process.cwd(), "src/styles/replica.css"), "utf8");

/**
 * The panel, rendered the way a visitor sees it.
 *
 * jsdom has no layout, so `installLayoutEngine()` supplies the measurements
 * React Flow reads (see that file). That makes the *structure* assertable
 * against the real library: the cards sit where `dagre` placed them at build time
 * (`schemaLayout.generated.ts`), React Flow renders them, and the app's
 * crow's-foot edge component draws the relationships. Path coordinates are
 * deliberately not asserted — the synthetic boxes make those invented — so
 * geometry is `layout.test.ts`'s job and the pixels are confirmed in a browser
 * during review (ticket 16).
 *
 * The panel is rendered through its shell here, not around it, because the shell
 * is where the lazy seam lives: the diagram module must be reachable through
 * `React.lazy`, which is what keeps React Flow out of the hero.
 */

beforeAll(() => {
  installLayoutEngine();
});

afterEach(cleanup);

const workspace = () => ({ openTable: vi.fn() }) as unknown as Workspace;

const layout = buildSchemaDiagram(demoTables);

const cards = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>(".react-flow__node[data-id]"));

const edges = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>(".react-flow__edge[data-id]"));

describe("the diagram is drawn from the demo schema", () => {
  it("renders a card for every demo table and an edge for every relationship", async () => {
    const view = render(<SchemaDiagram />);

    expect(cards(view.container).map((card) => card.dataset.id).sort()).toEqual(
      demoTables.map((table) => table.name).sort(),
    );

    // Edges are routed once nodes are measured, so they land a tick after the
    // cards — in a browser that is the frame after the canvas mounts.
    await waitFor(() => {
      expect(edges(view.container).map((edge) => edge.dataset.id).sort()).toEqual(
        demoRelationships(demoTables)
          .map((edge) => edge.id)
          .sort(),
      );
    });
    // The relationship count the panel prints is this one, not a claim.
    expect(layout.edges).toHaveLength(2);
  });

  it("shows column membership on each card — every column, its key role and its type", () => {
    const view = render(<SchemaDiagram />);

    for (const table of demoTables) {
      const card = view.container.querySelector<HTMLElement>(`.react-flow__node[data-id="${table.name}"]`);
      expect(card, `the diagram does not render ${table.name}`).not.toBeNull();
      for (const column of table.columns) {
        expect(
          within(card as HTMLElement).getByText(column.name),
          `${table.name}.${column.name} is missing from its card`,
        ).toBeTruthy();
      }
    }
  });

  it("draws each relationship between the columns that carry it", async () => {
    const view = render(<SchemaDiagram />);

    await waitFor(() => {
      expect(edges(view.container)).toHaveLength(demoRelationships(demoTables).length);
    });

    for (const relationship of demoRelationships(demoTables)) {
      const edge = view.container.querySelector<HTMLElement>(`.react-flow__edge[data-id="${relationship.id}"]`);
      expect(edge, `${relationship.id} is not drawn`).not.toBeNull();
      expect(
        edge?.getAttribute("aria-label"),
        "the relationship cannot be read by assistive technology",
      ).toContain(`${relationship.source}.${relationship.sourceColumn}`);
      expect(edge?.getAttribute("aria-label")).toContain(
        `${relationship.target}.${relationship.targetColumn}`,
      );
    }

    // The ends of the edges are handles on the FK and PK rows themselves, which
    // is what makes "this column references that column" legible on the cards.
    const handles = Array.from(view.container.querySelectorAll<HTMLElement>(".react-flow__handle"));
    const handleIds = handles.map((handle) => handle.getAttribute("data-handleid"));
    for (const relationship of demoRelationships(demoTables)) {
      expect(handleIds).toContain(relationship.sourceHandle);
      expect(handleIds).toContain(relationship.targetHandle);
    }
  });

  it("lets a card collapse to its key columns, and open again", () => {
    const view = render(<SchemaDiagram />);
    const card = view.container.querySelector<HTMLElement>('.react-flow__node[data-id="users"]');
    const users = demoTables.find((table) => table.name === "users");
    const nonKeyColumn = users?.columns.find((column) => !column.is_pk && !column.is_fk)?.name;

    expect(nonKeyColumn, "the users demo table has no non-key column to hide").toBeTruthy();
    expect(within(card as HTMLElement).getByText(nonKeyColumn as string)).toBeTruthy();

    fireEvent.click(
      within(card as HTMLElement).getByRole("button", { name: "Collapse users columns" }),
    );
    expect(within(card as HTMLElement).queryByText(nonKeyColumn as string)).toBeNull();
    expect(within(card as HTMLElement).getByText("id")).toBeTruthy();

    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "Expand users columns" }));
    expect(within(card as HTMLElement).getByText(nonKeyColumn as string)).toBeTruthy();
  });

  it("is a canvas a visitor can move around, not a picture", () => {
    const view = render(<SchemaDiagram />);

    // React Flow's own pane is what receives a drag, and the fit control is in
    // its Controls: on a narrow viewport the graph is panned at a readable zoom
    // rather than shrunk into a thumbnail.
    expect(view.container.querySelector(".react-flow__pane"), "the canvas cannot be panned").not.toBeNull();
    expect(view.container.querySelectorAll(".react-flow__controls-button").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reset layout" })).toBeTruthy();
  });

  it("labels the diagram for assistive technology", () => {
    render(<SchemaDiagram />);
    const canvas = screen.getByLabelText(
      `Schema diagram: ${demoTables.length} tables and ${demoRelationships(demoTables).length} relationships`,
    );
    expect(canvas).toBeTruthy();
  });
});

describe("the minimap follows the theme, as a replica of the app's", () => {
  /**
   * React Flow paints the mask as `fill` from the inline
   * `--xy-minimap-mask-background-color-props` custom property, so the property is
   * what the check can read (jsdom does not resolve `color-mix` to a pixel).
   */
  const maskValue = (container: HTMLElement): string => {
    const minimap = container.querySelector<HTMLElement>(".react-flow__minimap");
    expect(minimap, "the diagram renders no minimap").not.toBeNull();
    return minimap!.style.getPropertyValue("--xy-minimap-mask-background-color-props").trim();
  };

  it("derives the mask from the replica's canvas token instead of a hard-coded dark veil", () => {
    const view = render(<SchemaDiagram />);
    const mask = maskValue(view.container);

    expect(mask, "the mask is not derived from a theme token").toContain("var(--color-canvas)");
    // A literal here is what produced a black block over a white panel: the app
    // hard-codes `rgba(18,18,24,0.85)` and the replica inherited it.
    expect(mask, "the mask is hard-coded rather than themed").not.toMatch(/rgba?\(|#[0-9a-f]{3,8}/i);
  });

  it("reads a token that is dark in the dark theme and light in the light one", () => {
    // The mask is that token at 85%, so its luminance is the theme's: a light
    // theme whose canvas token was dark could not draw a light veil, whatever the
    // alpha. Read from the replica's stylesheet, not restated.
    const tokens = parseStylesheetTokens(REPLICA_CSS);
    const dark = parseColour(tokens.theme["--color-canvas"] ?? "");
    const light = parseColour(tokens.light["--color-canvas"] ?? "");
    expect(dark, "replica.css declares no dark --color-canvas").not.toBeNull();
    expect(light, "replica.css declares no light --color-canvas").not.toBeNull();
    expect(relativeLuminance(dark!)).toBeLessThan(0.1);
    expect(relativeLuminance(light!)).toBeGreaterThan(0.5);
    expect(maskValue(render(<SchemaDiagram />).container)).toContain("var(--color-canvas)");
  });
});

describe("the panel", () => {
  it("reports the demo schema's own counts, and can hide its legend", async () => {
    render(<VisualizerPanel workspace={workspace()} onSelectStop={() => {}} />);

    expect(
      await screen.findByText(
        `public · ${demoTables.length} tables, ${demoRelationships(demoTables).length} relationships`,
        {},
        { timeout: 10_000 },
      ),
    ).toBeTruthy();

    const toggle = screen.getByRole("button", { name: "Hide legend" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);

    expect(screen.getByRole("button", { name: "Show legend" })).toBeTruthy();
    expect(screen.queryByText("Many-to-one")).toBeNull();
  });

  it("reaches the diagram through the lazy seam, so the canvas only exists once its chunk is in", async () => {
    const view = render(<VisualizerPanel workspace={workspace()} onSelectStop={() => {}} />);

    // The canvas is not part of the shell: it arrives with the lazily imported
    // module, along with React Flow's own stylesheet. That the *chunk* is not in
    // the page's initial script graph is measured against the built site in
    // `lazy-chunk.test.ts` — jsdom cannot show what a browser fetched.
    const card = await screen.findByText(demoTables[0].name, {}, { timeout: 10_000 });
    expect(card).toBeTruthy();
    expect(view.container.querySelector(".react-flow")).not.toBeNull();
    expect(cards(view.container)).toHaveLength(demoTables.length);
    await waitFor(() => {
      expect(edges(view.container)).toHaveLength(demoRelationships(demoTables).length);
    });
  });
});
