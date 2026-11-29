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
 * The rule asserted: **every `lg:col-span-*` grid item also declares `min-w-0`**.
 * It is a source rule with a browser-measured justification rather than a
 * restatement of the implementation: the class is the only thing that makes the
 * measurement come out at `scrollWidth === clientWidth`.
 */
const SOURCE_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMPONENTS = join(SOURCE_ROOT, "src", "components");

/** Every `.astro`/`.tsx` file under `src/components`, relative to `www/src`. */
function componentFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return /\.(astro|tsx)$/.test(entry.name) ? [path] : [];
  });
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
  it("finds the spanning grid items at all", () => {
    // A regex that matched nothing would make this file vacuous, and a vacuous
    // guard is worse than none: it reports safety it never checked.
    const spanning = componentFiles(COMPONENTS).flatMap((file) => [
      ...readFileSync(file, "utf8").matchAll(COL_SPAN),
    ]);
    expect(
      spanning.length,
      "no `lg:col-span-*` grid item was found under www/src/components, so this check proves nothing",
    ).toBeGreaterThan(0);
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
