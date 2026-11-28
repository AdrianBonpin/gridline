import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { TIMELINE_STEPS } from "../data/timeline";

/**
 * The feature showcase and the pinned timeline, judged on the served artifact.
 *
 * Six properties this file owns, none of which a visual pass proves:
 *
 * 1. **One argument, stated once.** The no-paywall claim is the section's single
 *    statement, and the query → edit → stage story is its evidence — not one
 *    card among six.
 * 2. **Detail, not a card grid.** The remaining capabilities are native
 *    disclosures under the anchor, so they can be read one at a time.
 * 3. **Every timeline step is served.** The panels and captions are in the HTML
 *    before any script, in the data's order.
 * 4. **Pinning is progressive enhancement.** The sticky rules apply only under
 *    `prefers-reduced-motion: no-preference` *and* the class the script adds, so
 *    reduced motion and blocked scripts both leave an ordered stack.
 * 5. **Nothing hijacks scroll.** No document overflow, no fixed overlay, no
 *    scroll-capturing listener, and the existing anchors keep resolving.
 * 6. **The retired screenshots are gone**, from the assets, the sources, the
 *    served page and the documentation that describes the site.
 *
 * Like the other built-HTML contracts it skips itself on a checkout that has not
 * built; the release flow sets `GRIDLINE_REQUIRE_BUILT_SITE=1` so a missing build
 * is a failure instead.
 */
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const BUILD_HINT =
  "the built site is missing — run `bun run build:www` before the tests (this file judges the served " +
  "markup and stylesheet, not the source templates)";

const builtIndexHtml = built ? readFileSync(BUILT_INDEX, "utf8") : "";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** Text as a reader (or a text browser with scripts off) would see it. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === "#") {
      const codePoint =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

const stripComments = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "");

/** The served markup of one `<section id="…">`, without its trailing siblings. */
function section(html: string, id: string): string {
  const start = html.indexOf(`id="${id}"`);
  if (start === -1) return "";
  const open = html.lastIndexOf("<section", start);
  let cursor = html.indexOf(">", start) + 1;
  let depth = 1;
  while (cursor < html.length && depth > 0) {
    const nextOpen = html.indexOf("<section", cursor);
    const nextClose = html.indexOf("</section>", cursor);
    if (nextClose === -1) break;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      cursor = nextOpen + "<section".length;
      continue;
    }
    depth -= 1;
    cursor = nextClose + "</section>".length;
  }
  return html.slice(open, cursor);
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

const css = servedCss();

/** Remove one balanced at-rule block (`@media … { … }`) from a stylesheet. */
function withoutAtRule(source: string, prelude: RegExp): string {
  let result = source;
  for (;;) {
    const match = prelude.exec(result);
    if (!match) return result;
    const open = result.indexOf("{", match.index);
    if (open === -1) return result;
    let depth = 0;
    let end = open;
    for (; end < result.length; end += 1) {
      if (result[end] === "{") depth += 1;
      else if (result[end] === "}") {
        depth -= 1;
        if (depth === 0) {
          end += 1;
          break;
        }
      }
    }
    result = result.slice(0, match.index) + result.slice(end);
  }
}

const NO_PREFERENCE = /@media[^{]*prefers-reduced-motion:\s*no-preference[^{]*\{/g;
const reducedMotionAllowed = withoutAtRule(css, NO_PREFERENCE);

/** The body of the first at-rule matching `prelude`, without the at-rule itself. */
function atRuleBody(source: string, prelude: RegExp): string {
  const match = prelude.exec(source);
  if (!match) return "";
  const open = source.indexOf("{", match.index);
  if (open === -1) return "";
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  return "";
}

/** The first-party script the page loads before any interaction. */
const landingScript = existsSync(join(DIST, "landing.js"))
  ? readFileSync(join(DIST, "landing.js"), "utf8")
  : "";

/** Every text source under `www` the retired screenshots could still be named in. */
function siteTextSources(): { path: string; text: string }[] {
  const sources: { path: string; text: string }[] = [];
  const walk = (directory: string, accept: (name: string) => boolean) => {
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const absolute = join(entry.parentPath, entry.name);
      const path = relative(WWW_ROOT, absolute).split("\\").join("/");
      if (!accept(path)) continue;
      sources.push({ path: `www/${path}`, text: readFileSync(absolute, "utf8") });
    }
  };
  walk(join(WWW_ROOT, "src"), (path) => /\.(astro|ts|tsx|css|json|md)$/.test(path) && !/\.test\.tsx?$/.test(path));
  walk(join(WWW_ROOT, "public"), (path) => /\.(js|mjs|json|md)$/.test(path));
  walk(join(WWW_ROOT, "scripts"), (path) => /\.(js|mjs|ts)$/.test(path));
  return sources;
}

describe.skipIf(!built && !required)("the feature section states the argument once", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
  });

  it("serves the no-paywall argument exactly once inside #features", () => {
    const features = decodeEntities(stripComments(section(builtIndexHtml, "features")));
    expect(features, "the feature section is missing from the served page").not.toBe("");
    const occurrences = features.match(/no paywall/gi) ?? [];
    expect(
      occurrences.length,
      `the no-paywall argument is repeated ${occurrences.length} times inside #features; it is the ` +
        "section's one statement, so it belongs there once",
    ).toBe(1);
    expect(features).toContain("Everything the paid apps lock behind a subscription.");
  });

  it("presents the query → edit → stage story as the evidence, not as one card among equals", () => {
    const features = section(builtIndexHtml, "features");
    const beats = [...features.matchAll(/data-anchor-beat="([123])"/g)].map((match) => match[1]);
    expect(beats, "the anchor story is not broken into its three beats").toEqual(["1", "2", "3"]);
    expect(features, "the anchor does not show the query editor").toContain(
      'aria-label="Query editor panel"',
    );
    expect(features, "the anchor does not show the changes queue that proves the claim").toContain(
      'aria-label="Changes panel"',
    );
  });

  it("turns the other capabilities into expanded detail, not an identical card grid", () => {
    const features = section(builtIndexHtml, "features");
    const rows = [...features.matchAll(/data-capability="/g)];
    expect(rows.length, "the other capabilities are not rendered as disclosures").toBeGreaterThanOrEqual(4);
    expect(features, "the feature section still renders the retired card grid").not.toMatch(
      /feature-card|glass-card/,
    );
    expect(features, "a disclosure is not a native <details> element").toMatch(/<details\b/);
    expect(features, "the feature section still serves a screenshot image").not.toMatch(/<img\b/);
  });
});

describe.skipIf(!built && !required)("every timeline step is in the served HTML, in order", () => {
  it("serves one step per data entry, in the data's order", () => {
    const timeline = decodeEntities(stripComments(section(builtIndexHtml, "timeline")));
    expect(timeline, "the timeline section is missing from the served page").not.toBe("");
    expect(TIMELINE_STEPS.length).toBeGreaterThan(0);

    const markers = [...timeline.matchAll(/data-timeline-step="([^"]+)"/g)].map((match) => match[1]);
    expect(markers, "the served timeline does not contain every step").toEqual(
      TIMELINE_STEPS.map((step) => step.id),
    );
  });

  it("gives each step its heading, its caption, and the tour panel that illustrates it", () => {
    const timeline = decodeEntities(stripComments(section(builtIndexHtml, "timeline")));
    const chunks = timeline.split(/data-timeline-step="/).slice(1);

    TIMELINE_STEPS.forEach((step, index) => {
      const chunk = chunks[index] ?? "";
      expect(chunk, `step "${step.id}" is not in the served timeline`).toContain(step.title);
      expect(chunk, `step "${step.id}" has no served caption`).toContain(step.caption);
      expect(chunk, `step "${step.id}" does not reuse the "${step.label}" panel`).toContain(
        `aria-label="${step.label} panel"`,
      );
      expect(chunk, `step "${step.id}" has no served step number`).toContain(
        `Step ${index + 1} of ${TIMELINE_STEPS.length}`,
      );
    });
  });

  it("serves the steps as an ordered list, which is the no-script reading order", () => {
    const timeline = section(builtIndexHtml, "timeline");
    expect(timeline, "the timeline is not an ordered list").toMatch(/<ol\b/);
    expect((timeline.match(/<li\b/g) ?? []).length).toBeGreaterThanOrEqual(TIMELINE_STEPS.length);
  });
});

describe.skipIf(!built && !required)("pinning is progressive enhancement over a readable stack", () => {
  it("only makes a step sticky while motion is allowed", () => {
    const noPreferenceBlock = atRuleBody(
      css,
      /@media[^{]*prefers-reduced-motion:\s*no-preference[^{]*\{/,
    );
    expect(noPreferenceBlock, "the stylesheet has no reduced-motion opt-in block for the timeline").toContain(
      "data-timeline-pinned",
    );
    const sticky = /\.timeline-stage\s*\{[^}]*position:\s*sticky/i.test(noPreferenceBlock);
    expect(sticky, "the pinned stage is not made sticky inside the motion-safe block").toBe(true);
    expect(noPreferenceBlock, "pinning is not opt-in, so it would apply without the script").toContain(
      "[data-timeline-pinned]",
    );

    // The base state (reduced motion, or a script that never adds the attribute)
    // is a plain stack: no sticky position, no viewport-tall step.
    expect(
      /\.timeline-stage\s*\{[^}]*position:\s*sticky/i.test(reducedMotionAllowed),
      "the timeline stage is sticky even when motion is reduced",
    ).toBe(false);
    expect(
      /\.timeline-step\s*\{[^}]*min-height:\s*1[0-9][0-9]vh/i.test(reducedMotionAllowed),
      "a timeline step reserves pinned scroll distance even when motion is reduced",
    ).toBe(false);
  });

  it("adds the pinning attribute from the script only when reduced motion is not requested", () => {
    expect(landingScript, "dist/landing.js is missing").not.toBe("");
    expect(landingScript, "the script does not look for the timeline").toContain("data-timeline");
    expect(landingScript, "the script does not add the pinning attribute").toContain("data-timeline-pinned");
    expect(landingScript, "the script does not honour reduced motion").toContain(
      "prefers-reduced-motion: reduce",
    );
  });

  it("does not capture scrolling, overflow or the document itself", () => {
    expect(css, "the stylesheet hides the document's overflow").not.toMatch(
      /(?:^|[},])\s*(?:html|body)(?:\s*,\s*(?:html|body))*\s*\{[^}]*overflow(?:-[xy])?\s*:\s*hidden/i,
    );
    expect(css, "the timeline uses a fixed overlay").not.toMatch(
      /timeline[^{}]*\{[^}]*position:\s*fixed/i,
    );
    for (const trap of ["preventDefault", "wheel", "touchmove", "scrollTo", "scrollIntoView"]) {
      expect(landingScript, `landing.js captures scrolling with ${trap}`).not.toContain(trap);
    }
    for (const anchor of ["features", "download", "faq"]) {
      expect(builtIndexHtml, `#${anchor} no longer resolves`).toContain(`id="${anchor}"`);
    }
  });
});

describe.skipIf(!built && !required)("the retired screenshots are gone", () => {
  it("removes the site's screenshot assets and the unreferenced public image", () => {
    expect(existsSync(join(WWW_ROOT, "src/assets/screenshots"))).toBe(false);
    expect(existsSync(join(WWW_ROOT, "public/screenshots"))).toBe(false);
  });

  it("leaves no source or served page naming one", () => {
    for (const source of siteTextSources()) {
      expect(
        /assets\/screenshots|\/screenshots\/|json-popover\.png/.test(source.text),
        `${source.path} still references a retired screenshot`,
      ).toBe(false);
    }
    expect(builtIndexHtml, "the served page still names a screenshot").not.toMatch(
      /assets\/screenshots|\/screenshots\/|json-popover\.png/,
    );
  });

  it("emits no screenshot asset into the build", () => {
    const emitted = readdirSync(DIST, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(DIST, join(entry.parentPath, entry.name)).split("\\").join("/"));
    const retired = emitted.filter((path) =>
      /(?:^|\/)(?:home|data-grid|er-diagram|query-editor)\.[^/]+\.(?:avif|webp|png|jpg)$/i.test(path),
    );
    expect(retired, `the build still emits a retired screenshot: ${retired.join(", ")}`).toEqual([]);
  });

  it("describes the site as a demonstration, not as a set of screenshots", () => {
    const roadmap = readFileSync(join(REPO_ROOT, "ROADMAP.md"), "utf8");
    const websiteSection = /### Website & Docs([\s\S]*?)(?=\n### |\n## |$)/.exec(roadmap)?.[1] ?? "";
    expect(websiteSection, "ROADMAP.md has no Website & Docs section").not.toBe("");
    expect(websiteSection, "ROADMAP.md still describes the site as screenshots").not.toMatch(
      /screenshot/i,
    );

    const agents = readFileSync(join(REPO_ROOT, "AGENTS.md"), "utf8");
    expect(agents, "AGENTS.md does not describe the Demo Replica").toMatch(/Demo Replica/);
    expect(agents, "AGENTS.md does not record that the site carries no screenshots").toMatch(
      /no screenshots/i,
    );

    const wwwAgents = readFileSync(join(WWW_ROOT, "AGENTS.md"), "utf8");
    expect(wwwAgents, "www/AGENTS.md does not carry the timeline section").toContain("TimelineSection");
  });
});

describe.skipIf(!built && !required)("the timeline reuses the tour's panel modules", () => {
  it("renders the tour's components instead of a second copy of their markup", () => {
    const featureSource = readFileSync(
      join(WWW_ROOT, "src/components/sections/FeatureSection.astro"),
      "utf8",
    );
    expect(featureSource, "the anchor does not resolve its panels through the shared registry").toMatch(
      /staticPanelOf/,
    );

    const timelineSources = [
      readFileSync(join(WWW_ROOT, "src/components/sections/TimelineSection.astro"), "utf8"),
      ...readdirSync(join(WWW_ROOT, "src/components/timeline"))
        .filter((name) => name.endsWith(".astro"))
        .map((name) => readFileSync(join(WWW_ROOT, "src/components/timeline", name), "utf8")),
    ];
    expect(
      timelineSources.some((source) => /staticPanelOf/.test(source)),
      "the timeline does not resolve its panels through the shared registry",
    ).toBe(true);

    for (const [index, source] of timelineSources.entries()) {
      expect(
        source,
        `timeline source ${index} carries a panel's markup instead of importing the component`,
      ).not.toMatch(/aria-label=["'][^"']* panel["']/);
    }
  });
});
