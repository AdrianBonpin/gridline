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
 * 1. **One argument, stated once — and the story behind it told once.** The
 *    no-paywall claim is the section's single statement, and the query → edit →
 *    stage story is its evidence. The story is *demonstrated* by the Guided Tour
 *    in the hero and *illustrated* per capability by the timeline, so the
 *    section points at it: no beat list, no panel of its own. Three tellings of
 *    one story was the defect; what is asserted here is that there is one.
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

  it("names the query → edit → stage story once, as the argument's evidence, instead of re-telling it", () => {
    const features = section(builtIndexHtml, "features");
    expect(features, "the feature section is missing from the served page").not.toBe("");

    // The story is the evidence, so the section still says what the argument
    // rests on — and says where it is shown rather than showing it again.
    expect(
      features,
      "the feature section no longer names the demonstration its argument rests on, so the claim " +
        "is stated without evidence",
    ).toMatch(/Guided Tour above/);
    expect(
      features,
      "the feature section does not name the story the demonstration tells (a statement run, a " +
        "cell edited, the edit waiting in the changes queue)",
    ).toMatch(/changes queue/);

    // The three-beat re-telling is the tour's job. This is the property that
    // regresses if someone re-adds "Run a statement / Edit a cell / Watch it
    // wait" as a numbered list beside a second set of panels.
    expect(
      features,
      "the feature section re-tells the demonstration as numbered beats",
    ).not.toMatch(/data-anchor-beat/);
    expect(
      builtIndexHtml,
      "a beat list of the demonstration is served anywhere on the page — the story is told once, " +
        "by the tour, and pointed at from here",
    ).not.toMatch(/data-anchor-beat/);

    // …and it stages no copy of the app: a panel here would be the third telling.
    // (`staticCopies` counts the `inert` *attribute*, not the word: a comment
    // that explains the copies must not read as one.)
    const staticCopies = (markup: string) =>
      (stripComments(markup).match(/<[a-z][^>]*\binert\b[^>]*>/gi) ?? []).length;
    expect(
      features,
      "the feature section serves a tour panel, which is a second copy of the demonstration",
    ).not.toMatch(/aria-label="[^"]* panel"/);
    expect(
      staticCopies(features),
      "the feature section serves an inert copy of the app",
    ).toBe(0);

    // The page's copies are the timeline's, one per step: nothing is staged
    // twice, and the *interactive* telling stays the hero's alone.
    expect(
      staticCopies(section(builtIndexHtml, "timeline")),
      "the timeline does not serve one copy per step, so the page's only static telling is missing",
    ).toBe(TIMELINE_STEPS.length);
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

describe.skipIf(!built && !required)("the demonstration's copy reads as a sentence", () => {
  const served = decodeEntities(stripComments(builtIndexHtml)).replace(/\s+/g, " ");

  it("never serves the edit sentence without its relative clause", () => {
    // The sentence this flow once had to correct lived in the Features section's
    // "Edit a cell" beat: "Double-click a cell the application would let you
    // write." — missing its "that", so "the application" read as the direct
    // object of "Double-click a cell" and the clause had no subject for "would
    // let". The beat list is gone (the section stopped re-telling the story, see
    // the first describe in this file), so the wording is no longer served at
    // all; what remains worth asserting is that the broken construction cannot
    // come back with it — the page must never carry it, in any section, while
    // the corrected sentence is what an edit would have to restore.
    expect(
      served,
      'the page serves "Double-click a cell the application would let you write" — a sentence ' +
        'missing its relative clause\'s "that"; the edit beat reads "…a cell THAT the application ' +
        'would let you write"',
    ).not.toMatch(/Double-click a cell the application\b/);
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

describe.skipIf(!built && !required)("the page reuses the tour's panel modules, and only where it needs one", () => {
  it("renders the tour's components in the timeline, and no second copy of their markup", () => {
    const featureSource = readFileSync(
      join(WWW_ROOT, "src/components/sections/FeatureSection.astro"),
      "utf8",
    );
    // The Features section used to render two static panels beside a beat list.
    // It now carries neither: the demonstration is the hero's, the illustration
    // is the timeline's, and a third telling is what this section stopped doing.
    // A panel import creeping back is the regression — it brings the copy and
    // the beat list that went with it.
    expect(
      featureSource,
      "the Features section imports the panels again, so it is staging the demonstration a third time",
    ).not.toMatch(/staticPanelOf|staticWorkspace|hero\/panels/);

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

/**
 * The step's panel is a box, and a box is never clipped.
 *
 * The defect this holds: a two-column card is 596px wide at a 1440px viewport,
 * so the panel inside it gets **546px** — half what the same panel gets in the
 * replica window. The panels used to decide their split from `md:`, which is a
 * statement about the *window*, so at that width the Objects step drew its
 * desktop layout (a 280px object list beside a 256px detail pane). One field
 * pair — `px-4` and a `w-24` label — is 128px, so every value in the SIGNATURE
 * rows collapsed to `clientWidth: 0` (its `scrollWidth` 51, "SETOF orders") and
 * overlapped the next row's label, and the object's name was cut to
 * `get_user_or…`. Measured in Chrome 148 at 1440×900, dark; the same panel was
 * fine by accident at 390 (where `md:` is off) and clipped again at 768, where
 * a two-column card is only 290px.
 *
 * The fix is markup, not a script: the wrapper that serves a panel declares
 * itself a container (`@container`), and a panel's split also requires that
 * container to be wide enough (`md:@xl:` — 576px, above the 546 a card gives it
 * and below the 662px the replica window always has when `md` applies, so the
 * hero is untouched). The detail's own rows ask the *detail pane's* container
 * (`sm:@xs:` — 320px, under the 382px the hero's narrowest detail pane is).
 *
 * jsdom lays nothing out, so this cannot re-measure that. What it can hold is
 * the markup the fix consists of, which is exactly what a regression would
 * revert: after this, the browser check above is the evidence that the layout
 * is right, and these assertions are the evidence that the markup still asks the
 * question at all.
 */
describe.skipIf(!built && !required)("a served step's panel is asked for its own width", () => {
  /** One card's served markup, from its `data-timeline-step` to the next. */
  const stepChunks = (): string[] =>
    decodeEntities(stripComments(section(builtIndexHtml, "timeline")))
      .split(/data-timeline-step="/)
      .slice(1);

  /**
   * The panel region of a card: the wrapper that holds the panel, which is the
   * `inert` one — everything after it in the chunk is the panel itself.
   */
  const panelRegion = (chunk: string): string => {
    const at = chunk.search(/<div [^>]*\binert\b/);
    return at === -1 ? "" : chunk.slice(at);
  };

  /** Every `class` value inside a fragment. */
  const classValues = (fragment: string): string[] =>
    [...fragment.matchAll(/\bclass="([^"]*)"/g)].map((match) => match[1]);

  it("declares the container every step's panel is measured against", () => {
    const chunks = stepChunks();
    expect(chunks.length, "the served timeline has no steps").toBe(TIMELINE_STEPS.length);

    TIMELINE_STEPS.forEach((step, index) => {
      const region = panelRegion(chunks[index] ?? "");
      expect(region, `step "${step.id}" has no inert panel wrapper`).not.toBe("");
      expect(
        classValues(region).some((value) => value.split(/\s+/).includes("@container")),
        `step "${step.id}" does not declare its panel a container, so the panel can only decide its ` +
          `layout from the viewport — which is what clipped it`,
      ).toBe(true);
    });
  });

  it("never lets a viewport breakpoint alone decide a served panel's layout", () => {
    const viewportKeyed = /^(?:sm|md|lg|xl):/;
    const containerKeyed = /@(?:[a-z0-9]+|min-\[[^\]]+\]):/i;
    // A **direction** token is the decision that clipped: it is what turns the
    // panel into a 280px list beside a detail pane. A width on its own is not
    // — `sm:w-40` widens the tools panel's label column, and one label column
    // cannot cut another off — and a container query is `inline-size`, so a
    // height (`md:h-28`, a taller editor on a bigger window) cannot be asked of
    // one at all. Both are left to the viewport on purpose.
    const directionUtility = /^(?:flex-row|flex-row-reverse|flex-col|flex-col-reverse)$/;

    TIMELINE_STEPS.forEach((step, index) => {
      const region = panelRegion(stepChunks()[index] ?? "");
      for (const value of classValues(region)) {
        for (const token of value.split(/\s+/)) {
          if (!viewportKeyed.test(token) || containerKeyed.test(token)) continue;
          if (!directionUtility.test(token.split(":").pop() ?? "")) continue;
          throw new Error(
            `step "${step.id}" keys \`${token}\` to the viewport alone: a panel served into a ` +
              `two-column card is ~546px wide, so a viewport breakpoint draws its desktop layout ` +
              `in half the room and the panel's own \`overflow-hidden\` cuts the result off. ` +
              `Pair it with the container step that is wide enough (e.g. \`md:@xl:\`).`,
          );
        }
      }
    });
  });

  it("asks for enough of the panel before setting a 280px list beside its detail", () => {
    // A 280px list plus a detail that can hold one field pair needs ~500px of
    // panel, so the split's container step has to be one a 546px card *fails*
    // (`@lg` = 512, `@xl` = 576). A smaller step (`@sm`, `@md`) would put the
    // desktop split back inside the card, and the defect with it; removing the
    // split would lose the panel's desktop layout entirely. The panels are the
    // authority here because the numbers are theirs, not the timeline's.
    const splits = ["ObjectsPanel", "QueryPanel", "ExplorerPanel"].map((name) => ({
      name,
      source: readFileSync(join(WWW_ROOT, `src/components/hero/panels/${name}.tsx`), "utf8"),
    }));

    for (const { name, source } of splits) {
      expect(source, `${name} splits from the viewport alone`).not.toMatch(/\bmd:flex-row\b/);
      expect(
        source,
        `${name} does not set its 280px list beside the detail only when the panel is wide enough ` +
          `(\`md:@lg:\` or \`md:@xl:\`)`,
      ).toMatch(/\bmd:@(?:lg|xl):flex-row\b/);
    }
  });

  it("ships the container queries those classes depend on", () => {
    // Tailwind drops a variant it does not know, and the panel would then never
    // split at all — in the replica window too. So the emitted stylesheet has to
    // carry the steps the markup asks for.
    for (const step of ["20rem", "32rem", "36rem"]) {
      expect(
        css.includes(`@container (width>=${step})`),
        `the served stylesheet has no \`${step}\` container query, so the panel's split is dead CSS`,
      ).toBe(true);
    }
    // ...and it is the *nested* one: the container step sits inside an `md`
    // media query, so a narrow window never splits even when it happens to be
    // wide enough — the replica window's own behaviour, kept.
    const mediaBlocks = (query: string): string[] => {
      const blocks: string[] = [];
      let from = 0;
      for (;;) {
        const at = css.indexOf(query, from);
        if (at === -1) return blocks;
        let depth = 0;
        let end = css.length;
        for (let index = at; index < css.length; index += 1) {
          if (css[index] === "{") depth += 1;
          else if (css[index] === "}") {
            depth -= 1;
            if (depth === 0) {
              end = index;
              break;
            }
          }
        }
        blocks.push(css.slice(at, end));
        from = at + query.length;
      }
    };
    expect(
      mediaBlocks("@media (width>=48rem){").some((block) =>
        block.includes("@container (width>=36rem)"),
      ),
      "the container step is not gated on the viewport too, so a narrow window would still split",
    ).toBe(true);
  });
});
