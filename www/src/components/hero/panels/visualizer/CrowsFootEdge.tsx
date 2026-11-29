import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/react";

/**
 * A relationship, drawn as a crow's foot.
 *
 * **This is a port, not an interpretation.** It is
 * `desktop/src/components/db-viewer/CrowsFootEdge.tsx` line for line: the same
 * `getSmoothStepPath` call with the same `borderRadius`, the same `#3b82f6`
 * default stroke (the app hard-codes the edge colour rather than reading the
 * accent token), the same marker geometry (`S = 10`, `G = 4`, a 6-unit fork), the
 * same 2-unit round-capped markers, and the same rule that the direction comes
 * from `origRight` — the layout's own left/right decision — so dragging a card
 * never flips a symbol from foot to bar.
 *
 * The only change is typing: the app reads `data` through `any`, this reads it
 * through `CrowsFootData` because the site's TypeScript has no `any`.
 */

/** The app's edge colour: `const C = "#3b82f6"`. */
const C = "#3b82f6";
/** The app's marker length: `const S = 10`. */
const S = 10;
/** The app's marker gap from the handle: `const G = 4`. */
const G = 4;

interface CrowsFootData {
  startMarker?: string;
  endMarker?: string;
  origRight?: boolean;
  cardinality?: string;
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

  const sm = (data ?? ({} as CrowsFootData)).startMarker as string | undefined;
  const em = (data ?? ({} as CrowsFootData)).endMarker as string | undefined;
  // The app's rule, kept as written: use the direction the layout decided, and
  // only fall back to the current coordinates when there is no stored one.
  const stored = (data ?? ({} as CrowsFootData)).origRight as boolean | undefined;
  const right = stored !== undefined ? stored : targetX < sourceX ? false : true;
  const sOff = right ? 1 : -1;
  const tOff = right ? -1 : 1;
  const sDir = right ? 1 : -1;
  const tDir = right ? -1 : 1;

  const edgeColor = (style as { stroke?: string } | undefined)?.stroke ?? C;

  return (
    <g>
      <BaseEdge id={id} path={edgePath} style={{ stroke: edgeColor, strokeWidth: 1.5, ...style }} />
      {sm && <Mark type={sm} cx={sourceX + sOff * G} cy={sourceY} dir={sDir} color={edgeColor} />}
      {em && <Mark type={em} cx={targetX + tOff * G} cy={targetY} dir={tDir} color={edgeColor} />}
    </g>
  );
}

function Mark({
  type,
  cx,
  cy,
  dir,
  color,
}: {
  type: string;
  cx: number;
  cy: number;
  dir: number;
  color: string;
}) {
  if (type === "one") {
    return (
      <line x1={cx} y1={cy - S} x2={cx} y2={cy + S} stroke={color} strokeWidth={2} strokeLinecap="round" />
    );
  }
  if (type === "many") {
    const sp = 6;
    const tx = cx + dir * S;
    return (
      <g>
        <line x1={cx} y1={cy - sp} x2={tx} y2={cy} stroke={color} strokeWidth={2} strokeLinecap="round" />
        <line x1={cx} y1={cy} x2={tx} y2={cy} stroke={color} strokeWidth={2} strokeLinecap="round" />
        <line x1={cx} y1={cy + sp} x2={tx} y2={cy} stroke={color} strokeWidth={2} strokeLinecap="round" />
      </g>
    );
  }
  return null;
}
