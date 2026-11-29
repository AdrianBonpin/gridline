import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { startBackgroundField } from "./backgroundFieldRuntime";
import {
  gzipFile as gzipBytes,
  readChunk,
  shippedScripts,
} from "./servedScripts";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
} from "./builtSite";

/**
 * The Background Field, judged on the served artifact and on its measured cost.
 *
 * Two of the ticket's acceptance items are provable here, without a browser:
 *
 * 1. **It is decoration, and only on the landing page.** The canvas is in the
 *    served `/` markup, inside an `aria-hidden` container, with no text and no
 *    focusable descendant, and the container is taken out of flow by the served
 *    stylesheet so it cannot reflow the page (CLS ≈ 0). The site's other pages
 *    are served without it: they are held to token and typography compliance
 *    only, so a decorative canvas there would be a redesign the spec excludes.
 * 2. **It is a particle field, and the shipped bytes say so.** The built chunk
 *    carries no stroke call and no path between two particles — the field is
 *    dots drifting, never a node graph — which is the rule the served artifact
 *    is the strongest place to keep.
 * 3. **It fits the budget.** The field's own chunk and the page's first-party
 *    JavaScript before any interaction are measured as gzip bytes against the
 *    spec's ≤ 90 KB budget.
 *
 * What this file cannot do is run the loop: pausing when off screen, pausing
 * when the tab is hidden, and the single static frame under
 * `prefers-reduced-motion` need a real layout, a real visibility state and a
 * real animation frame. Those are decided by the pure predicates in
 * `backgroundField.ts` (asserted in `backgroundField.test.ts`) and observed in
 * the reviewed browser flow (ticket 16). Claiming a behavioural proof from
 * jsdom would be a fiction, so this file states what it verifies instead.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/**
 * The page the field is mounted on, and the pages it deliberately is not.
 *
 * The field is the landing page's own surface. `/changelog`, `/roadmap` and
 * `/404` receive token and typography compliance only (spec → Boundaries), so a
 * decorative canvas there is a redesign the spec puts out of scope — the field's
 * own behaviour and cost are unchanged, it simply is not mounted there.
 */
const FIELD_PAGES = ["index.html"] as const;
const PAGES_WITHOUT_FIELD = ["changelog/index.html", "roadmap/index.html", "404.html"] as const;

const readPage = (file: string) => readFileSync(join(DIST, file), "utf8");
const builtIndexHtml = built ? readPage("index.html") : "";

/** The spec's budget: first-party JavaScript on `/` before any interaction. */
const FIRST_PARTY_BUDGET_BYTES = 90 * 1024;
/** The field's own budget: it must stay a rounding error next to the island. */
const FIELD_BUDGET_BYTES = 4 * 1024;

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

/** The field's container in a served page, including its canvas. */
function fieldMarkup(html: string): string {
  const match = /<div[^>]*class="[^"]*\bbackground-field\b[^"]*"[^>]*>[\s\S]*?<\/div>/i.exec(
    stripComments(html),
  );
  expect(match, "the served page carries no Background Field container").not.toBeNull();
  return match?.[0] ?? "";
}

/** Every stylesheet the build emitted, as one document. */
function servedCss(): string {
  const assets = join(DIST, "_astro");
  if (!existsSync(assets)) return "";
  return readdirSync(assets)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(join(assets, name), "utf8"))
    .join("\n");
}

/** Every rule whose selector names the given class, as `selector` and `body`. */
function rulesFor(css: string, className: string): Array<{ selector: string; body: string }> {
  const rules: Array<{ selector: string; body: string }> = [];
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selector = new RegExp(`(^|[},])\\s*([^{}]*\\.${className}\\b[^{}]*)\\{`, "g");
  for (const match of source.matchAll(selector)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    let depth = 0;
    for (let index = open; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          rules.push({ selector: match[2].trim(), body: source.slice(open + 1, index) });
          break;
        }
      }
    }
  }
  return rules;
}

/**
 * Both measurements below come from `./servedScripts`, the module the panel
 * budget reads too: `/`'s initial script graph (`shippedScripts`) and the gzip
 * size of one built file (`gzipBytes`). One implementation, so the two budgets
 * cannot disagree about what the page shipped.
 */

/** The one shipped chunk that carries the field's script. */
function fieldChunk(scripts: Set<string>): string {
  const matches = [...scripts].filter((url) => {
    const file = join(DIST, url.replace(/^\//, ""));
    return existsSync(file) && readFileSync(file, "utf8").includes("data-background-field");
  });
  expect(
    matches,
    "no shipped chunk carries the Background Field's script, or more than one does — the field must " +
      "be exactly one first-party module the page loads",
  ).toHaveLength(1);
  return matches[0];
}

describe("a page the field cannot start on", () => {
  it("is a no-op rather than an error when there is no canvas", () => {
    // The whole point of the field's failure path: markup that is not there, a
    // script that fails, or a browser that refuses a context must cost the page
    // nothing — not a thrown error, not a console entry, not a hole in layout.
    const empty = { querySelector: () => null } as unknown as Document;
    expect(startBackgroundField(empty)).toBe(false);
  });

  it("is a no-op when the browser refuses a 2D context", () => {
    const canvas = {
      getContext: () => {
        throw new Error("2D canvas is unavailable");
      },
    };
    const doc = {
      querySelector: () => canvas,
      documentElement: { classList: { contains: () => false } },
      hidden: false,
      defaultView: null,
    } as unknown as Document;
    expect(startBackgroundField(doc)).toBe(false);
  });
});

describe.skipIf(!built && !required)("the field is served as decoration", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  for (const page of PAGES_WITHOUT_FIELD) {
    it(`/${page === "index.html" ? "" : page} is served without the decorative canvas`, () => {
      // The spec's allowance for these pages is tokens and typography, and the
      // field is neither: it is this page's decoration, with its own canvas and
      // its own script.
      expect(
        readPage(page),
        `${page} carries the landing page's Background Field`,
      ).not.toMatch(/\bbackground-field\b|\bdata-background-field\b/);
    });
  }

  for (const page of FIELD_PAGES) {
    it(`/${page === "index.html" ? "" : page} serves the canvas inside an aria-hidden container`, () => {
      const html = readPage(page);
      const field = fieldMarkup(html);

      // Absent from the accessibility tree: the container is aria-hidden and
      // carries no role, label or heading that would put it back in.
      expect(field, `${page}: the field container is not aria-hidden`).toMatch(
        /<div[^>]*\baria-hidden="true"/i,
      );
      expect(field, `${page}: the field container carries a role`).not.toMatch(/\brole=/i);
      expect(field, `${page}: the field container carries a label`).not.toMatch(
        /\baria-(?:label|labelledby|describedby)=/i,
      );

      // A canvas, and nothing else: no text, no image with meaning, no control.
      expect(field, `${page}: the field has no canvas`).toMatch(/<canvas\b/i);
      const withoutCanvas = field.replace(/<canvas\b[^>]*>\s*<\/canvas>/i, "");
      expect(
        withoutCanvas.replace(/<[^>]*>/g, "").trim(),
        `${page}: the field carries text, which would make decoration content`,
      ).toBe("");
      expect(field, `${page}: the field carries markup other than its canvas`).not.toMatch(
        /<(?:a|button|input|select|textarea|img|h[1-6]|p|span|svg|iframe|form|label)\b/i,
      );

      // Nothing in the field is reachable by keyboard or by a screen reader's
      // focus order, and nothing inside it can be focused programmatically.
      expect(field, `${page}: the field is focusable`).not.toMatch(/\btabindex=/i);
      expect(field, `${page}: the field is editable`).not.toMatch(/\bcontenteditable=/i);
      expect(field, `${page}: the canvas is part of the reading order`).not.toMatch(
        /<canvas\b[^>]*\btabindex/i,
      );
    });
  }

  it("loads its own script without blocking first paint, and no content waits for it", () => {
    const html = stripComments(builtIndexHtml);
    const scripts = shippedScripts(DIST, html);
    const chunk = fieldChunk(scripts);

    // The field's own tag must be deferred or a module — a classic synchronous
    // script would block the parser on decoration. (`type="module"` is
    // deferred by definition; `defer` says the same thing explicitly.)
    const tag = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].find(
      (match) => match[1] === chunk,
    )?.[0];
    expect(tag, `nothing in the served page loads the field chunk ${chunk}`).toBeTruthy();
    expect(
      tag,
      `the field's script tag is neither a module nor deferred, so it blocks first paint: ${tag}`,
    ).toMatch(/type=["']module["']|\bdefer\b/i);

    // Nothing waits for the field: no `<noscript>` undo, and no attribute on
    // the canvas reserves space before the script measures it, so a blocked or
    // failed script leaves the page exactly as served.
    //
    // The page does serve one `<noscript>` rule, and it is not this: it hides the
    // navigation's theme toggle, the one control whose whole behaviour is
    // JavaScript, and it is reviewed rule by rule in `no-js-visibility.test.ts`
    // (only `#theme-toggle{display:none}` is allowed to appear in a `<noscript>`
    // on this site). So the assertion here is the field's own: no fallback for the
    // field, named or addressed, and nothing that draws one.
    const noscriptBlocks = [
      ...html.matchAll(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/gi),
    ].map((match) => match[1]);
    for (const block of noscriptBlocks) {
      expect(
        block,
        "the page carries a <noscript> fallback for the field, so something waits for its script",
      ).not.toMatch(/background[-_]?field|canvas/i);
    }
    const canvasTag = /<canvas\b[^>]*>/i.exec(fieldMarkup(html))?.[0] ?? "";
    expect(canvasTag, "the canvas reserves space in the markup").not.toMatch(
      /\b(?:width|height)="\d+"/i,
    );
  });

  it("the served stylesheet takes the field out of flow", () => {
    const css = servedCss();
    expect(css, "the build emitted no stylesheet").not.toBe("");

    const hosts = rulesFor(css, "background-field")
      .filter((rule) => !rule.selector.includes("background-field__canvas"))
      .map((rule) => rule.body)
      .join("\n");
    expect(hosts, "the served stylesheet has no rule for the field container").not.toBe("");
    expect(
      hosts,
      "the field container is not positioned out of flow, so it can reflow the page (CLS)",
    ).toMatch(/position\s*:\s*(?:absolute|fixed)\b/);
    expect(hosts, "the field container can swallow pointer events over the page").toMatch(
      /pointer-events\s*:\s*none\b/,
    );
    expect(hosts, "the field container is in front of the page content").not.toMatch(
      /z-index\s*:\s*[1-9]/,
    );
  });
});

describe.skipIf(!built && !required)("the field's cost is measured, not assumed", () => {
  it("ships one small first-party chunk", () => {
    const scripts = shippedScripts(DIST, builtIndexHtml);
    const chunk = fieldChunk(scripts);
    const bytes = gzipBytes(join(DIST, chunk.replace(/^\//, "")));
    expect(
      bytes,
      `the field's chunk ${chunk} is ${bytes} bytes of gzip JavaScript; the field's budget is ` +
        `${FIELD_BUDGET_BYTES} bytes. The field is decoration on a page whose budget is already ` +
        `committed to the island — keep it to canvas and arithmetic.`,
    ).toBeLessThanOrEqual(FIELD_BUDGET_BYTES);
  });

  it("keeps the page's first-party JavaScript inside its budget", () => {
    const scripts = shippedScripts(DIST, builtIndexHtml);
    expect(scripts.size, "no first-party script is reachable from the built page").toBeGreaterThan(0);

    const measured = [...scripts].sort().map((url) => {
      const file = join(DIST, url.replace(/^\//, ""));
      const bytes = existsSync(file) ? gzipBytes(file) : 0;
      return { url, bytes };
    });
    const total = measured.reduce((sum, entry) => sum + entry.bytes, 0);

    // The spec's budget, measured against the shipped bytes: ≤ 90 KB gzip of
    // first-party JavaScript on `/` before any interaction. A budget overrun is
    // a defect, not a trade-off to note, which is why it fails here.
    expect(
      total,
      `first-party JavaScript on / is ${(total / 1024).toFixed(2)} KB gzip, over the ` +
        `${FIRST_PARTY_BUDGET_BYTES / 1024} KB budget: ${measured
          .map((entry) => `${entry.url} ${(entry.bytes / 1024).toFixed(2)} KB`)
          .join(", ")}`,
    ).toBeLessThanOrEqual(FIRST_PARTY_BUDGET_BYTES);

    // Nothing in the field adds a second request: the field's script is one
    // chunk that was already counted above.
    expect(fieldChunk(scripts)).toMatch(/^\/_astro\/[^/]+\.js$/);
  });
});

describe.skipIf(!built && !required)("the shipped field is dots, never a graph", () => {
  it("carries no stroke call and no path between two particles", () => {
    // The field's rule, judged on the bytes a visitor downloads rather than on
    // the source: a connecting line needs a stroke (or a second path between two
    // positions). `backgroundField.test.ts` keeps the parameter and export
    // surface clean and `backgroundFieldRuntime.test.ts` proves the canvas is
    // never stroked; this is the artifact-level backstop, so a link added through
    // some other route still fails a pull request.
    const chunk = fieldChunk(shippedScripts(DIST, builtIndexHtml));
    const source = readChunk(DIST, chunk);
    expect(source, `the field's chunk ${chunk} never fills the canvas`).toContain("fill");
    expect(
      source,
      `the field's chunk ${chunk} strokes the canvas — the Background Field is a particle field of ` +
        "drifting dots, with no connecting lines",
    ).not.toMatch(/\bstroke(?:Style|\s*\()/);
    expect(
      source,
      `the field's chunk ${chunk} draws a line between two positions, which is the node-graph the ` +
        "field must not be",
    ).not.toMatch(/\blineTo\b/);
  });
});
