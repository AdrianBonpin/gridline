import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { TIMELINE_STEPS } from "../data/timeline";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The feature showcase and the feature timeline, judged on the served artifact.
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
 * 4. **The timeline is a grid, not a pinned sequence.** Two columns on a wide
 *    viewport and one on a narrow one, laid out by the served stylesheet; no
 *    sticky stage, no viewport-height step, and no script attribute that turns
 *    pinning on. Reduced motion has nothing left to disable, and a blocked
 *    script changes nothing, because the grid is the only layout.
 * 5. **Nothing hijacks scroll.** No document overflow, no fixed overlay, no
 *    scroll-capturing listener, and the existing anchors keep resolving.
 * 6. **The retired screenshots are gone**, from the assets, the sources, the
 *    served page and the documentation that describes the site.
 *
 * Like the other built-HTML contracts it skips itself on a checkout that has not
 * built; the release flow sets `GRIDLINE_REQUIRE_BUILT_SITE=1` so a missing build
 * is a failure instead.
 */
const required = REQUIRE_BUILT_SITE;
const REPO_ROOT = join(WWW_ROOT, "..");
const built = builtPage();
const builtIndexHtml = readBuiltPage();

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

describe.skipIf(!built && !required)("the timeline is a two-column grid, with nothing to pin", () => {
  it("lays the steps out in a grid that is one column until `md`", () => {
    const timeline = section(builtIndexHtml, "timeline");
    const list = /<ol\b[^>]*\bclass="([^"]*)"/.exec(timeline)?.[1] ?? "";
    expect(list, "the timeline's steps are not laid out as a grid").toMatch(/(?:^|\s)grid(?:\s|$)/);
    expect(list, "the grid is not two columns on a wide viewport").toContain("md:grid-cols-2");
    expect(list, "the grid has no explicit single-column base").toMatch(/(?:^|\s)grid-cols-1(?:\s|$)/);
    expect(timeline, "the timeline still serves a pinned stage wrapper").not.toContain(
      "timeline-stage",
    );

    // The two-column layout is in the served stylesheet, not in a script: a
    // visitor with scripts blocked gets the same grid as one with them on.
    expect(
      css,
      "the served stylesheet has no two-column grid rule, so the layout is not real without a script",
    ).toMatch(/repeat\(\s*2\s*,\s*minmax\(0,\s*1fr\)\s*\)/);
  });

  it("puts each step's caption before its own panel, in the served markup", () => {
    const timeline = decodeEntities(stripComments(section(builtIndexHtml, "timeline")));
    const chunks = timeline.split(/data-timeline-step="/).slice(1);

    TIMELINE_STEPS.forEach((step, index) => {
      const chunk = chunks[index] ?? "";
      const captionAt = chunk.indexOf(step.caption);
      const panelAt = chunk.indexOf(`aria-label="${step.label} panel"`);
      expect(captionAt, `step "${step.id}" has no served caption`).toBeGreaterThan(-1);
      expect(panelAt, `step "${step.id}" has no served panel`).toBeGreaterThan(-1);
      expect(
        captionAt,
        `step "${step.id}" serves its panel before its caption, so the card does not read caption-first`,
      ).toBeLessThan(panelAt);
    });
  });

  it("reserves no viewport height and pins nothing", () => {
    expect(
      css,
      "the served stylesheet still carries the timeline's pinning rules",
    ).not.toContain("data-timeline-pinned");
    expect(
      css,
      "a timeline rule still reserves viewport height or goes sticky",
    ).not.toMatch(/\.timeline-(?:step|stage)\b[^{}]*\{[^{}]*(?:min-height:[^;}]*(?:v|s|d|l)h|position:\s*sticky)/i);

    // The same rule, read at the source: a step is a card in a grid, so no
    // source file may reintroduce a sticky stage or a viewport-height step.
    const timelineSources = [
      readFileSync(join(WWW_ROOT, "src/components/sections/TimelineSection.astro"), "utf8"),
      ...readdirSync(join(WWW_ROOT, "src/components/timeline"))
        .filter((name) => name.endsWith(".astro"))
        .map((name) => readFileSync(join(WWW_ROOT, "src/components/timeline", name), "utf8")),
    ];
    for (const [index, source] of timelineSources.entries()) {
      // Comments are stripped first: this is a rule about what a step is laid out
      // as, and a source comment explaining the pinning that was removed is not
      // a pinning rule.
      const code = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/\/\/[^\n]*/g, "");
      expect(
        code,
        `timeline source ${index} still pins or reserves viewport height for a step`,
      ).not.toMatch(/\b(?:sticky|vh)\b/);
    }
  });

  it("leaves no timeline hook in the script, so a blocked script changes nothing", () => {
    expect(landingScript, "dist/landing.js is missing").not.toBe("");
    expect(landingScript, "the script still looks for the timeline").not.toContain("data-timeline");
    expect(
      landingScript,
      "the script still subscribes to reduced motion for a timeline that no longer moves",
    ).not.toMatch(/matchMedia\(\s*["']\(prefers-reduced-motion/);
    expect(
      section(builtIndexHtml, "timeline"),
      "the timeline section still carries the script's pinning hook",
    ).not.toContain("data-timeline-pinned");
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
