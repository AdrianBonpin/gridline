import type { DemoTable } from "../../demoData";
import { SCHEMA_LAYOUT, type SchemaPlacement } from "./schemaLayout.generated";
import { demoRelationships, type DiagramEdge, type DiagramNode, type SchemaDiagram } from "./schema";

/**
 * The diagram's structure: the cards where `dagre` put them, and one edge per
 * foreign key.
 *
 * Where the cards go is **not** decided at runtime. `dagre` laid the demo schema
 * out at build time (`scripts/generate-schema-layout.ts`), because the panel's
 * chunk has a 60 KB gzip budget and React Flow alone is ~59.6 KB of it — the
 * rendering is the part that has to stay live, so the arrangement is the part
 * that is frozen (ADR 0007).
 *
 * `verifyPlacements` is what keeps that honest. Frozen positions are only
 * legitimate while they still describe the demo schema, so a generated layout
 * that does not cover exactly the tables it is drawn with is a hard error naming
 * the command that regenerates it — never a diagram that silently renders
 * unlaid-out cards, and never a card at a stale position belonging to a table
 * that has since been renamed.
 */

const REGENERATE = "run `bun run --filter gridline-www layout:schema`";

/** The generated positions, checked against the tables they will be drawn for. */
export function verifyPlacements(
  tables: readonly DemoTable[],
  placements: readonly SchemaPlacement[] = SCHEMA_LAYOUT.placements,
): SchemaPlacement[] {
  const expected = new Set(tables.map((table) => table.name));
  const seen = new Set<string>();

  for (const placement of placements) {
    if (!expected.has(placement.id)) {
      throw new Error(
        `the diagram's generated layout places "${placement.id}", which is not in the demo schema — ${REGENERATE}`,
      );
    }
    if (seen.has(placement.id)) {
      throw new Error(`the diagram's generated layout places "${placement.id}" twice — ${REGENERATE}`);
    }
    seen.add(placement.id);
    if (![placement.x, placement.y, placement.width, placement.height].every(Number.isFinite)) {
      throw new Error(
        `the diagram's generated layout has no position for "${placement.id}" — ${REGENERATE}`,
      );
    }
  }

  const missing = [...expected].filter((name) => !seen.has(name));
  if (missing.length > 0) {
    throw new Error(
      `the diagram's generated layout has no card for ${missing.join(", ")} — ${REGENERATE}`,
    );
  }

  return [...placements];
}

/**
 * The diagram for a schema: positions from the generated layout, columns from the
 * tables themselves, and one edge per relationship.
 */
export function buildSchemaDiagram(tables: readonly DemoTable[]): SchemaDiagram {
  const byName = new Map(tables.map((table) => [table.name, table]));
  const placements = verifyPlacements(tables);

  const nodes: DiagramNode[] = placements.map((placement) => {
    const table = byName.get(placement.id);
    if (!table) {
      throw new Error(`the diagram's generated layout places "${placement.id}", which is not in the demo schema`);
    }
    return {
      id: placement.id,
      table,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
    };
  });

  const edges: DiagramEdge[] = demoRelationships(tables);

  const width = Math.max(0, ...nodes.map((node) => node.x + node.width));
  const height = Math.max(0, ...nodes.map((node) => node.y + node.height));

  return { nodes, edges, width, height };
}
