import { describe, expect, it } from "vitest";
import { demoTables } from "../../demoData";
import { buildSchemaDiagram, verifyPlacements } from "./layout";
import { SCHEMA_LAYOUT, type SchemaPlacement } from "./schemaLayout.generated";
import { renderLayoutModule, computeDemoSchemaLayout } from "../../../../../scripts/generate-schema-layout";
import {
  FIT_VIEW_PADDING,
  HEADER_HEIGHT,
  LAPTOP_CANVAS,
  MIN_READABLE_ZOOM,
  NARROW_CANVAS,
  NODE_WIDTH,
  ROW_HEIGHT,
  demoRelationships,
  drawnZoom,
  fitZoom,
  nodeHeight,
  sourceHandleId,
  targetHandleId,
} from "./schema";

/**
 * The diagram's structure and scale arithmetic, asserted without a DOM.
 *
 * These are the properties a visitor can check by looking: every demo table has
 * a card, every foreign key is drawn from the column that declares it to the
 * column it points at, no two cards overlap, and the diagram holds a readable
 * scale on a phone.
 *
 * The expected values come from `demoTables` — the same module the tree, the
 * grid and the query results read — and never from the layout's own output, so
 * the test cannot agree with a broken layout by construction. Adding a table or
 * a foreign key to the demo schema moves these assertions with it; that is why
 * the counts are computed rather than written down.
 *
 * The positions are frozen (dagre ran at build time, ADR 0007), which adds one
 * obligation this file discharges: the committed layout is compared against a
 * fresh `dagre` run, so it cannot drift from `demoData` without a failure.
 */

const diagram = buildSchemaDiagram(demoTables);

/** Every FK column in the demo schema whose referenced table is in the same graph. */
const declaredForeignKeys = demoTables.flatMap((table) =>
  table.columns
    .filter((column) => column.fk_ref && demoTables.some((candidate) => candidate.name === column.fk_ref?.[0]))
    .map((column) => ({
      table: table.name,
      column: column.name,
      targetTable: column.fk_ref?.[0] as string,
      targetColumn: column.fk_ref?.[1] as string,
    })),
);

describe("the committed layout is dagre's, not a hand-placed drawing", () => {
  it("matches a fresh dagre run over the demo schema, byte for byte", () => {
    // A hand-edited card position, a table renamed in `demoData` without
    // regenerating, or a dagre bump all land here with the command to run.
    expect(
      renderLayoutModule(computeDemoSchemaLayout()),
      "the committed schema layout is not what dagre computes for the demo schema — run " +
        "`bun run --filter gridline-www layout:schema`",
    ).toBe(renderLayoutModule(SCHEMA_LAYOUT));
  });

  it("refuses a generated layout that does not cover the demo schema", () => {
    const complete: SchemaPlacement[] = [...SCHEMA_LAYOUT.placements];

    expect(() =>
      verifyPlacements(
        demoTables,
        complete.filter((placement) => placement.id !== demoTables[0].name),
      ),
    ).toThrow(/layout:schema/);

    expect(() =>
      verifyPlacements(demoTables, [
        ...complete,
        { id: "a_table_that_does_not_exist", x: 0, y: 0, width: NODE_WIDTH, height: 100 },
      ]),
    ).toThrow(/layout:schema/);

    expect(() =>
      verifyPlacements(demoTables, [...complete, { ...complete[0] }]),
    ).toThrow(/layout:schema/);

    // ...and the real layout passes, so the guard is not simply always throwing.
    expect(verifyPlacements(demoTables)).toHaveLength(demoTables.length);
  });
});

describe("the diagram is the demo schema", () => {
  it("draws one card per demo table, and no other", () => {
    expect(diagram.nodes.map((node) => node.id).sort()).toEqual(demoTables.map((table) => table.name).sort());
    for (const node of diagram.nodes) {
      const table = demoTables.find((candidate) => candidate.name === node.id);
      expect(table, `${node.id} has a card but is not in the demo schema`).toBeDefined();
      // The card's content is the demo table itself, not a copy that could drift.
      expect(node.table).toBe(table);
    }
  });

  it("gives every card a row for every one of its columns", () => {
    for (const node of diagram.nodes) {
      expect(node.table.columns.length, `${node.id} carries no columns`).toBeGreaterThan(0);
      expect(node.height, `${node.id}'s card is not tall enough for its columns`).toBe(
        nodeHeight(node.table.columns.length),
      );
      expect(node.width).toBe(NODE_WIDTH);
      expect(node.height).toBeGreaterThanOrEqual(HEADER_HEIGHT + node.table.columns.length * ROW_HEIGHT);
    }
  });

  it("draws one relationship per foreign key, from the FK column to the PK column", () => {
    expect(diagram.edges).toHaveLength(declaredForeignKeys.length);

    for (const foreignKey of declaredForeignKeys) {
      const edge = diagram.edges.find(
        (candidate) =>
          candidate.source === foreignKey.table &&
          candidate.sourceColumn === foreignKey.column &&
          candidate.target === foreignKey.targetTable,
      );
      const name = `${foreignKey.table}.${foreignKey.column} → ${foreignKey.targetTable}.${foreignKey.targetColumn}`;

      expect(edge, `the demo schema declares ${name} but the diagram does not draw it`).toBeDefined();
      expect(edge?.targetColumn).toBe(foreignKey.targetColumn);
      // The handles are the app's: the edge lands on the columns that carry the
      // key, which is what makes the relationship readable on the card.
      expect(edge?.sourceHandle).toBe(sourceHandleId(foreignKey.column));
      expect(edge?.targetHandle).toBe(targetHandleId(foreignKey.targetColumn));

      const referenced = demoTables
        .find((table) => table.name === foreignKey.targetTable)
        ?.columns.find((column) => column.name === foreignKey.targetColumn);
      expect(
        referenced?.is_pk,
        `${name} points at a column the demo schema does not declare as a primary key`,
      ).toBe(true);
    }
  });

  it("counts the relationships it draws, rather than claiming a number", () => {
    expect(demoRelationships(demoTables)).toHaveLength(diagram.edges.length);
    // An FK to a table outside the graph would be a dangling edge; none is drawn.
    expect(diagram.edges.every((edge) => diagram.nodes.some((node) => node.id === edge.target))).toBe(true);
  });
});

describe("the diagram's geometry", () => {
  it("places every card at a non-negative position", () => {
    for (const node of diagram.nodes) {
      expect(Number.isFinite(node.x) && Number.isFinite(node.y), `${node.id} has no position`).toBe(true);
      expect(node.x, `${node.id} starts left of the diagram's origin`).toBeGreaterThanOrEqual(0);
      expect(node.y, `${node.id} starts above the diagram's origin`).toBeGreaterThanOrEqual(0);
    }
  });

  it("reports the graph's extent, so a canvas can fit it", () => {
    const right = Math.max(...diagram.nodes.map((node) => node.x + node.width));
    const bottom = Math.max(...diagram.nodes.map((node) => node.y + node.height));
    expect(diagram.width).toBe(right);
    expect(diagram.height).toBe(bottom);
    expect(diagram.width).toBeGreaterThan(0);
  });

  it("does not overlap two cards", () => {
    const overlaps = (left: (typeof diagram.nodes)[number], right: (typeof diagram.nodes)[number]) =>
      left.x < right.x + right.width &&
      right.x < left.x + left.width &&
      left.y < right.y + right.height &&
      right.y < left.y + left.height;

    for (const [index, node] of diagram.nodes.entries()) {
      for (const other of diagram.nodes.slice(index + 1)) {
        expect(
          overlaps(node, other),
          `the ${node.id} and ${other.id} cards overlap, which makes both illegible`,
        ).toBe(false);
      }
    }
  });
});

describe("the diagram survives a narrow viewport", () => {
  it("shows the whole graph on a laptop canvas, above the readable floor", () => {
    const zoom = fitZoom(diagram, LAPTOP_CANVAS);

    expect(zoom, "the graph does not fit a laptop canvas at a readable scale").toBeGreaterThanOrEqual(
      MIN_READABLE_ZOOM,
    );
    expect(diagram.width * zoom).toBeLessThanOrEqual(LAPTOP_CANVAS.width);
    expect(diagram.height * zoom).toBeLessThanOrEqual(LAPTOP_CANVAS.height);
  });

  it("does not shrink itself into illegibility on a phone — it holds its scale and pans", () => {
    // This is the choice the panel documents, asserted as a property rather than
    // left to the eye: fitting the graph into a 286px canvas needs a zoom below
    // the readable floor, so the canvas keeps the floor and pans instead. What
    // must never happen is the diagram being scaled *under* the floor and drawn
    // as a thumbnail whose column labels are two pixels tall.
    expect(
      fitZoom(diagram, NARROW_CANVAS),
      "the whole graph now fits a phone canvas at a readable zoom — the minimum zoom can be re-derived from it",
    ).toBeLessThan(MIN_READABLE_ZOOM);

    expect(drawnZoom(diagram, NARROW_CANVAS)).toBe(MIN_READABLE_ZOOM);
    // Every card is still drawn whole at that zoom (cards never overlap, and the
    // canvas pans): nothing is scaled to zero and nothing is cropped in place.
    for (const node of diagram.nodes) {
      expect(node.width * drawnZoom(diagram, NARROW_CANVAS)).toBeGreaterThan(
        NODE_WIDTH * MIN_READABLE_ZOOM - 1,
      );
    }
  });

  it("leaves the padding fitView is given, rather than scaling the graph to the very edge", () => {
    expect(FIT_VIEW_PADDING).toBeGreaterThan(0);
    const zoom = fitZoom(diagram, LAPTOP_CANVAS);
    expect(diagram.width * zoom).toBeLessThan(LAPTOP_CANVAS.width);
  });
});
