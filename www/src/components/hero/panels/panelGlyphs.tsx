/**
 * The four icons the Objects and Tools panels draw that the page's **initial**
 * graph also draws, as raw SVG.
 *
 * The application draws them with `lucide-react`, and so did this port. lucide's
 * icons are one module each, so the moment a *deferred* panel imports an icon the
 * eager reproduction also imports — `Search`, `Tag` and `Upload` in the Home
 * screen's action row and search field, `ChevronDown` on its filters — the module
 * stops being inlined in the island's chunk and is split into a chunk of its own.
 * That chunk is then reachable from the initial graph, so every visitor pays a
 * separate gzip stream (header, footer, and no shared compression window) before
 * reaching the stop that shows the panel. Measured on `www/dist`: importing these
 * four from `lucide-react` cost the initial graph 851 B of extra chunks for 637 B
 * of net growth, which is the reserve the rest of the tour is planned against.
 *
 * This is the same fix, for the same reason, that `visualizer/Glyph.tsx` records:
 * "A handful of 24×24 stroke paths is a few hundred bytes inline." An icon that is
 * only ever in the deferred panels' own graph (`FunctionSquare`, `GitBranch`,
 * `ListOrdered`, `Puzzle`, `HardDrive`, `ArrowLeftRight`, `Check`, `Copy`, `X`) is
 * still imported from `lucide-react`, because there it costs the initial graph
 * nothing.
 *
 * The geometry below is Lucide's, at its 24×24 viewBox and 2-unit stroke, so these
 * render exactly as the components they replace — the DOM an `svg` with the same
 * paths and the same `className`, which is what lucide renders too.
 */

import type { ReactNode } from "react";

export type PanelGlyphName = "chevron-down" | "search" | "tag" | "upload";

const ICONS: Record<PanelGlyphName, ReactNode> = {
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  search: (
    <>
      <path d="m21 21-4.34-4.34" />
      <circle cx={11} cy={11} r={8} />
    </>
  ),
  tag: (
    <>
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
      <circle cx={7.5} cy={7.5} r={0.5} fill="currentColor" />
    </>
  ),
  upload: (
    <>
      <path d="M12 3v12" />
      <path d="m17 8-5-5-5 5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </>
  ),
};

/**
 * One glyph. `className` is passed through rather than merged, so the panel keeps
 * the exact class string the application writes on the icon.
 */
export function PanelGlyph({
  name,
  size,
  className,
}: {
  name: PanelGlyphName;
  size: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {ICONS[name]}
    </svg>
  );
}
