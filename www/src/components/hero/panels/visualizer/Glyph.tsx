/**
 * The card's glyphs, as raw SVG.
 *
 * The application draws them with `lucide-react`, and so did this card — but a
 * bare `import { Key } from "lucide-react"` does not stay inside the panel's chunk
 * on this build: each icon is its own module, so the diagram's chunk graph grew
 * three more requests (`eye`, `key`, `table-2`, 726 B) and the panel went from one
 * request to four. A handful of 24×24 stroke paths is a few hundred bytes inline,
 * so they live here and the panel is a single fetch again.
 *
 * `lazy-chunk.test.ts` asserts that displaying the panel adds exactly one request,
 * which is the property those imports were breaking. An icon that is already in
 * the page's initial graph (the rail's, the tree's) can still be imported for
 * free; these are the ones that were not.
 */

export type GlyphName =
  | "table"
  | "view"
  | "key"
  | "reference"
  | "chevron-up"
  | "chevron-down"
  | "rotate-ccw";

/** Lucide's geometry, at its 24×24 viewBox and 2-unit stroke. */
const PATHS: Record<GlyphName, string[]> = {
  table: [
    "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18",
  ],
  view: [
    "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  ],
  key: [
    "m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4",
    "m21 2-9.6 9.6",
    "M11.5 13.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0",
  ],
  reference: ["M5 12h14", "m12 5 7 7-7 7"],
  "chevron-up": ["m18 15-6-6-6 6"],
  "chevron-down": ["m6 9 6 6 6-6"],
  "rotate-ccw": ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"],
};

export function Glyph({ name, size }: { name: GlyphName; size: number }) {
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
      className="shrink-0"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
