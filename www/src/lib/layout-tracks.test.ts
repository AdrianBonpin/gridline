import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A narrow-viewport layout rule no component test can see.
 *
 * A CSS grid item's automatic minimum size is its **min-content** width, so a
 * track holding something that cannot shrink (a replica panel built from fixed
 * `min-w-*` columns, a wide table, a diagram canvas) stretches the whole column
 * past the viewport and gives the document a horizontal scrollbar. The rule that
 * prevents it is one declaration — `min-width: 0` on the item — and it has no
 * effect at all until the viewport is narrower than the content.
 *
 * That is exactly what happened on the landing page: at a 390 px viewport the
 * feature showcase's copy and replica tracks were both laid out at 522 px and
 * `document.documentElement.scrollWidth` read 546, so a phone could pan the page
 * sideways. Nothing in the suite noticed, because nothing in the suite lays
 * anything out; a browser flow found it, and this is the guard that keeps it
 * found.
 *
 * **The grid the hazard lives in has moved, and so has the anchor.** The landing
 * page has one multi-track grid left that holds replica panels — the feature
 * timeline's two-column `<ol>` — because the feature section stopped staging its
 * own panels (it points at the Guided Tour instead). So the guard names that grid
 * and its card directly rather than scanning for `lg:col-span-*` classes, which
 * no component declares any more: an anchor that matches nothing is a vacuous
 * guard, and a vacuous guard reports safety it never checked. The general
 * `col-span` sweep stays for the next grid that spans columns, without pretending
 * it is the anchor.
 */
const SOURCE_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMPONENTS = join(SOURCE_ROOT, "src", "components");

/** The timeline's grid, and the card that fills one of its tracks. */
const TIMELINE = readFileSync(join(COMPONENTS, "sections", "TimelineSection.astro"), "utf8");
const TIMELINE_CARD = readFileSync(join(COMPONENTS, "timeline", "TimelineStep.astro"), "utf8");

/** Every `.astro`/`.tsx` file under `src/components`, relative to `www/src`. */
function componentFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return /\.(astro|tsx)$/.test(entry.name) ? [path] : [];
  });
}

/** The class attribute of the first element in a source whose opening tag matches. */
function classesOf(source: string, openTag: RegExp): string {
  const tag = openTag.exec(source)?.[0] ?? "";
  return /class="([^"]*)"/.exec(tag)?.[1] ?? "";
}

/** A grid item that spans columns on the `lg` breakpoint. */
const COL_SPAN = /\bclass="([^"]*\blg:col-span-\d+[^"]*)"/g;

interface Finding {
  file: string;
  classes: string;
}

function gridItemsMissingMinWidth(): Finding[] {
  const findings: Finding[] = [];
  for (const file of componentFiles(COMPONENTS)) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(COL_SPAN)) {
      const classes = match[1];
      if (/\bmin-w-0\b/.test(classes)) continue;
      findings.push({ file: file.slice(SOURCE_ROOT.length), classes });
    }
  }
  return findings;
}

describe("grid tracks cannot stretch the page past the viewport", () => {
  it("finds the replica grid and its card, so a pass is not an empty read", () => {
    // A regex that matched nothing would make this file vacuous, and a vacuous
    // guard is worse than none: it reports safety it never checked.
    const grid = classesOf(TIMELINE, /<ol\b[^>]*\bclass="[^"]*"[^>]*>/);
    expect(grid, "the timeline's steps are no longer a grid container").toMatch(/(?:^|\s)grid(?:\s|$)/);
    expect(grid, "the timeline's grid is no longer two columns on a wide viewport").toMatch(
      /\bmd:grid-cols-2\b/,
    );

    const card = classesOf(TIMELINE_CARD, /<li\b[^>]*\bclass="[^"]*"[^>]*>/);
    expect(
      card,
      "no grid item holding a replica panel was found under www/src/components, so this check " +
        "proves nothing",
    ).not.toBe("");
  });

  it("requires the grid item that holds a replica panel to declare min-w-0", () => {
    // The measured defect this holds: a replica panel's min-content width (522px
    // at the narrowest layouts) is wider than one timeline column, and a grid
    // item's automatic minimum size *is* that width — so without `min-w-0` the
    // track stretches and the document scrolls sideways.
    const card = classesOf(TIMELINE_CARD, /<li\b[^>]*\bclass="[^"]*"[^>]*>/);
    expect(
      card.split(/\s+/),
      "the card that holds a replica panel does not declare `min-w-0`. Its automatic minimum " +
        "size is then the panel's min-content width, which stretches the column past the viewport " +
        "on a narrow screen and gives the page a horizontal scrollbar (measured: 546 px of " +
        "document at a 390 px viewport). Add `min-w-0`.",
    ).toContain("min-w-0");
  });

  it("requires every spanning grid item to also declare min-w-0", () => {
    const findings = gridItemsMissingMinWidth();
    expect(
      findings.map((finding) => `www${finding.file}: ${finding.classes}`),
      "a grid item that spans columns on `lg` does not declare `min-w-0`. Its automatic " +
        "minimum size is then its min-content width, which stretches the column past the " +
        "viewport on a narrow screen and gives the page a horizontal scrollbar (measured: 546 px " +
        "of document at a 390 px viewport before this was added). Add `min-w-0`.",
    ).toEqual([]);
  });
});
