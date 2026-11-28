import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/react";

/**
 * A relationship, drawn as a crow's foot.
 *
 * This mirrors `desktop/src/components/db-viewer/CrowsFootEdge.tsx`: the path is
 * React Flow's own `getSmoothStepPath`, and the cardinality is drawn on the ends
 * rather than described in a label alone — a bar for "one", a three-pronged fork
 * for "many". In the demo schema every foreign key is many-to-one, so the foot
 * sits at the referencing column and the bar at the referenced one, which is the
 * same convention the application uses.
 *
 * The direction comes from the edge's data (`origRight`), computed once by the
 * layout, and not from the current coordinates: dragging a card must not flip a
 * symbol from foot to bar.
 */

const MARK_LENGTH = 10;
const FORK_SPREAD = 6;
const GAP = 4;

const EDGE_COLOUR = "var(--accent)";

interface CrowsFootData {
  startMarker?: "one" | "many";
  endMarker?: "one" | "many";
  origRight?: boolean;
  [key: string]: unknown;
}

export function CrowsFootEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
}: EdgeProps) {
  const [edgePath] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 8,
  });

  const { startMarker, endMarker, origRight } = (data ?? {}) as CrowsFootData;
  const right = origRight ?? targetX >= sourceX;
  const colour = (style?.stroke as string | undefined) ?? EDGE_COLOUR;

  return (
    <g>
      <BaseEdge id={id} path={edgePath} style={{ stroke: colour, strokeWidth: 1.5, ...style }} />
      {startMarker && (
        <Mark
          type={startMarker}
          cx={sourceX + (right ? GAP : -GAP)}
          cy={sourceY}
          direction={right ? 1 : -1}
          colour={colour}
        />
      )}
      {endMarker && (
        <Mark
          type={endMarker}
          cx={targetX + (right ? -GAP : GAP)}
          cy={targetY}
          direction={right ? -1 : 1}
          colour={colour}
        />
      )}
    </g>
  );
}

function Mark({
  type,
  cx,
  cy,
  direction,
  colour,
}: {
  type: "one" | "many";
  cx: number;
  cy: number;
  direction: number;
  colour: string;
}) {
  if (type === "one") {
    return (
      <line
        x1={cx}
        y1={cy - MARK_LENGTH}
        x2={cx}
        y2={cy + MARK_LENGTH}
        stroke={colour}
        strokeWidth={2}
        strokeLinecap="round"
      />
    );
  }

  const tip = cx + direction * MARK_LENGTH;
  return (
    <g>
      <line x1={cx} y1={cy - FORK_SPREAD} x2={tip} y2={cy} stroke={colour} strokeWidth={2} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={tip} y2={cy} stroke={colour} strokeWidth={2} strokeLinecap="round" />
      <line x1={cx} y1={cy + FORK_SPREAD} x2={tip} y2={cy} stroke={colour} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}
