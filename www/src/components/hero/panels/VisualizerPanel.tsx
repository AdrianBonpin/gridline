import { demoTables, type DemoTable } from "../demoData";

/**
 * Schema visualizer: the demo schema's tables and foreign keys as a diagram.
 *
 * It is drawn from the same `demoTables` the tree reads, so the two cannot
 * disagree, and the relationship count under the diagram is counted rather than
 * claimed. What it is not yet: the application's own rendering. Ticket 13
 * replaces this layout with `@xyflow/react` plus `dagre` (the libraries the app
 * uses), imported lazily so the hero never waits for them. Until then this is a
 * hand-drawn orthogonal layout and says nothing about React Flow.
 */

const BOX_WIDTH = 190;
const HEADER_HEIGHT = 24;
const ROW_HEIGHT = 16;
const COLUMN_PITCH = 250;
const ROW_PITCH = 158;
const COLUMNS = 2;
const MARGIN = 16;

interface PlacedTable {
  table: DemoTable;
  x: number;
  y: number;
  height: number;
}

const columnY = (placed: PlacedTable, index: number) =>
  placed.y + HEADER_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2;

function place(tables: DemoTable[]): PlacedTable[] {
  return tables.map((table, index) => ({
    table,
    x: MARGIN + (index % COLUMNS) * COLUMN_PITCH,
    y: MARGIN + Math.floor(index / COLUMNS) * ROW_PITCH,
    height: HEADER_HEIGHT + table.columns.length * ROW_HEIGHT,
  }));
}

export default function VisualizerPanel() {
  const placed = place(demoTables);
  const byName = new Map(placed.map((entry) => [entry.table.name, entry]));

  const relationships = placed.flatMap((child) =>
    child.table.columns.flatMap((column, columnIndex) => {
      if (!column.fk_ref) return [];
      const parent = byName.get(column.fk_ref[0]);
      if (!parent) return [];
      const parentColumn = parent.table.columns.findIndex(
        (candidate) => candidate.name === column.fk_ref?.[1],
      );
      const childRight = child.x + BOX_WIDTH;
      const parentLeft = parent.x;
      const leftToRight = childRight <= parentLeft;
      return [
        {
          id: `${child.table.name}.${column.name}`,
          x1: leftToRight ? childRight : child.x,
          y1: columnY(child, columnIndex),
          x2: leftToRight ? parentLeft : parentLeft + BOX_WIDTH,
          y2: columnY(parent, Math.max(parentColumn, 0)),
        },
      ];
    }),
  );

  const width = COLUMNS * COLUMN_PITCH + MARGIN * 2;
  const height = Math.ceil(placed.length / COLUMNS) * ROW_PITCH + MARGIN * 2;

  return (
    <section
      role="region"
      aria-label="Schema visualizer panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
        <span className="text-[10px] text-[var(--text-muted)]">
          public · {demoTables.length} tables, {relationships.length} relationships
        </span>
        <span className="flex items-center gap-2 text-[9px] text-[var(--text-subtle)]">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" /> primary key
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full border border-[var(--text-subtle)]" /> foreign
            key
          </span>
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Schema diagram: ${demoTables.length} tables, ${relationships.length} relationships`}
          className="h-auto w-full min-w-120"
        >
          {relationships.map((relationship) => {
            const midX = (relationship.x1 + relationship.x2) / 2;
            return (
              <g key={relationship.id}>
                <path
                  d={`M ${relationship.x1} ${relationship.y1} H ${midX} V ${relationship.y2} H ${relationship.x2}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                <circle cx={relationship.x1} cy={relationship.y1} r={2.5} fill="var(--accent)" />
                <circle cx={relationship.x2} cy={relationship.y2} r={2.5} fill="var(--accent)" />
              </g>
            );
          })}

          {placed.map((placedTable) => (
            <g key={placedTable.table.name}>
              <rect
                x={placedTable.x}
                y={placedTable.y}
                width={BOX_WIDTH}
                height={placedTable.height}
                rx={6}
                fill="var(--surface)"
                stroke="var(--border)"
              />
              <path
                d={`M ${placedTable.x} ${placedTable.y + HEADER_HEIGHT} h ${BOX_WIDTH}`}
                stroke="var(--border)"
              />
              <text
                x={placedTable.x + 8}
                y={placedTable.y + HEADER_HEIGHT - 8}
                fontSize={11}
                fontWeight={600}
                fill="var(--text)"
                fontFamily="var(--font-mono)"
              >
                {placedTable.table.name}
              </text>
              {placedTable.table.columns.map((column, index) => (
                <g key={column.name}>
                  <circle
                    cx={placedTable.x + 12}
                    cy={columnY(placedTable, index) - 3}
                    r={2}
                    fill={column.is_pk || column.is_fk ? "var(--accent)" : "var(--border)"}
                  />
                  <text
                    x={placedTable.x + 20}
                    y={columnY(placedTable, index)}
                    fontSize={10}
                    fill={column.is_pk ? "var(--text)" : "var(--text-muted)"}
                    fontFamily="var(--font-mono)"
                  >
                    {column.name}
                  </text>
                  <text
                    x={placedTable.x + BOX_WIDTH - 8}
                    y={columnY(placedTable, index)}
                    fontSize={9}
                    fill="var(--text-subtle)"
                    textAnchor="end"
                    fontFamily="var(--font-mono)"
                  >
                    {column.data_type}
                  </text>
                </g>
              ))}
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}
