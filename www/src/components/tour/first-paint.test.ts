import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { TOUR_STOPS } from "./stops";
import {
  BUILT_INDEX,
  BUILT_LANDING_SCRIPT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "../../lib/builtSite";

/**
 * The Guided Tour's first painted frame, judged on the served artifact.
 *
 * The visibility rule the whole page follows applies to the hero too, and the
 * tour is the one place where it could quietly stop being true: an island that
 * only paints after its script loads is a blank hero for a visitor whose script
 * is blocked. So this checks `www/dist/index.html` itself — the markup a text
 * browser (or a search crawler) receives — rather than the component.
 *
 * It also holds the second half of the ticket's constraint: one replica, shown
 * at every width. The retired arrangement shipped the desktop island *and* a
 * mobile screenshot, which meant the island's markup was served to a viewport
 * that hid it and would never hydrate it.
 *
 * And it holds the name of the element the tour is staged in. That wrapper was
 * `.hero-screenshot` from when it wrapped a picture; the picture is long gone,
 * so the class is `.hero-tour` — one name, written in the markup, the
 * stylesheet and `landing.js`, pinned here so the stale one cannot come back.
 *
 * Skips itself on a checkout that has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1`
 * makes a missing build a failure instead.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const html = readBuiltPage();
const stripComments = (source: string) => source.replace(/<!--[\s\S]*?-->/g, "");

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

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

const served = decodeEntities(stripComments(html));

/** Every class token written in a fragment of markup. */
function classTokens(markup: string): string[] {
  return [...markup.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/));
}

function heroMarkup(): string {
  const match = /<header[^>]*id="hero"[\s\S]*?<\/header>/.exec(served);
  return match?.[0] ?? "";
}

// --- the tour container's name ---------------------------------------------

/**
 * The class on the element the Guided Tour is staged in.
 *
 * The reveal is wired end to end by this one name: the markup carries it, the
 * stylesheet animates `.hero-tour.is-revealed`, and `landing.js` adds that class
 * to the element it finds with it. It is private to the site — no other page,
 * script, stylesheet or test selector uses it — so the name is free to describe
 * what the element holds rather than what used to be in it.
 */
const TOUR_CONTAINER = "hero-tour";

/** The name the container carried while it wrapped a picture. Retired with the picture. */
const RETIRED_CONTAINER = "hero-screenshot";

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

/** The `landing.js` the build emits, which is `public/landing.js` served as-is. */
const landingScript = existsSync(BUILT_LANDING_SCRIPT)
  ? readFileSync(BUILT_LANDING_SCRIPT, "utf8")
  : "";

/** The bodies of every at-rule matching `prelude`, without the at-rules themselves. */
function atRuleBodies(source: string, prelude: RegExp): string[] {
  const pattern = new RegExp(prelude.source, prelude.flags.includes("g") ? prelude.flags : `${prelude.flags}g`);
  const bodies: string[] = [];
  for (const match of source.matchAll(pattern)) {
    const open = source.indexOf("{", match.index);
    if (open === -1) continue;
    let depth = 0;
    for (let index = open; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          bodies.push(source.slice(open + 1, index));
          break;
        }
      }
    }
  }
  return bodies;
}

/** The declarations of every rule in `source` whose selector names `selector`. */
function declarationsFor(source: string, selector: string): string[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => match[1].includes(selector))
    .map((match) => match[2]);
}

/** The element the island sits inside, in the served hero. */
function tourContainer(): { classes: string[]; inner: string } | null {
  const hero = heroMarkup();
  for (const match of hero.matchAll(/<div\b[^>]*class="([^"]*)"[^>]*>/gi)) {
    const classes = match[1].split(/\s+/).filter(Boolean);
    if (!classes.includes(TOUR_CONTAINER)) continue;
    // The element's own content, so the island can be shown to sit *inside* the
    // named element rather than beside it.
    const start = (match.index ?? 0) + match[0].length;
    let depth = 1;
    let cursor = start;
    while (cursor < hero.length && depth > 0) {
      const nextOpen = hero.indexOf("<div", cursor);
      const nextClose = hero.indexOf("</div>", cursor);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth += 1;
        cursor = nextOpen + "<div".length;
        continue;
      }
      depth -= 1;
      cursor = nextClose + "</div>".length;
    }
    return { classes, inner: hero.slice(start, depth === 0 ? cursor - "</div>".length : hero.length) };
  }
  return null;
}

/** Every served page, as a visitor (or a crawler) is served it. */
function servedPages(): Array<{ what: string; text: string }> {
  if (!built) return [];
  return readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) => ({
      what: `the served page /${relative(DIST, join(entry.parentPath, entry.name)).split("\\").join("/")}`,
      text: readFileSync(join(entry.parentPath, entry.name), "utf8"),
    }));
}

/** Every script the build emitted: the first-party one and the bundle's chunks. */
function servedScripts(): Array<{ what: string; text: string }> {
  const scripts = landingScript
    ? [{ what: "the served landing.js", text: landingScript }]
    : [];
  const assets = join(DIST, "_astro");
  if (!existsSync(assets)) return scripts;
  return scripts.concat(
    readdirSync(assets)
      .filter((name) => name.endsWith(".js"))
      .map((name) => ({
        what: `the served script /_astro/${name}`,
        text: readFileSync(join(assets, name), "utf8"),
      })),
  );
}

/**
 * The site's own live sources a class name could be written in.
 *
 * Two exclusions, both deliberate. Test files are skipped because this contract
 * has to *name* the retired class to assert its absence. `www/e2e/` is skipped
 * because its reports are recorded measurements, not code — `06-performance.md`
 * quotes `DIV.hero-screenshot` in a layout-shift trace taken before the rename,
 * and recorded evidence is left as it was measured.
 */
function liveSources(): Array<{ what: string; text: string }> {
  const sources: Array<{ what: string; text: string }> = [];
  const walk = (directory: string, accept: (path: string) => boolean) => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = relative(WWW_ROOT, join(entry.parentPath, entry.name)).split("\\").join("/");
      if (!accept(path)) continue;
      sources.push({
        what: `www/${path}`,
        text: readFileSync(join(entry.parentPath, entry.name), "utf8"),
      });
    }
  };
  walk(
    join(WWW_ROOT, "src"),
    (path) => /\.(astro|ts|tsx|css|json|md)$/.test(path) && !/\.test\.tsx?$/.test(path),
  );
  walk(join(WWW_ROOT, "public"), (path) => /\.(js|mjs|json|md)$/.test(path));
  walk(join(WWW_ROOT, "scripts"), (path) => /\.(js|mjs|ts)$/.test(path));
  return sources;
}

describe.skipIf(!built && !required)("the guided tour is in the served markup", () => {
  it("the production build exists", () => {
    expect(
      built,
      `${BUILT_INDEX} is missing — run \`bun run build:www\` before the tests`,
    ).toBe(true);
  });

  it("serves every stop's label and description, with no script having run", () => {
    const hero = heroMarkup();
    expect(hero, "the served page has no #hero header").not.toBe("");

    for (const stop of TOUR_STOPS) {
      expect(hero, `the served hero never names the "${stop.label}" stop`).toContain(stop.label);
      // Every stop's description is served, not fetched: the picker's dots carry
      // it as their tooltip, so a visitor with scripts blocked can read what any
      // dot would show by hovering it.
      expect(
        hero,
        `the served hero does not carry the "${stop.label}" stop's description`,
      ).toContain(stop.caption);
    }
    const first = TOUR_STOPS[0];
    expect(hero, "the first stop's description exists only after hydration").toContain(first.caption);
  });

  /**
   * The chrome the maintainer asked to drop, judged where it would still count:
   * in the markup, before any script could remove it. A position counter, a
   * "Next:" step and a "Previous stop" button read as a wizard; the tour walks
   * itself forward, so the visitor is told what they are looking at and is given
   * a way to pick a stop, and nothing else.
   */
  it("serves no stop counter and no scripted next or previous step", () => {
    const hero = heroMarkup();
    expect(hero, "the hero still carries the 'Stop N of M' counter").not.toMatch(
      /Stop\s*\d+\s*of\s*\d+/,
    );
    expect(hero, "the hero still carries a 'Next: <stop>' step control").not.toContain("Next: ");
    expect(hero, "the hero still carries a 'Previous stop' control").not.toContain("Previous stop");
  });

  it("ships one island instance, shown at every width, instead of a screenshot fallback", () => {
    const hero = heroMarkup();
    expect(
      hero.match(/<astro-island/g) ?? [],
      `the hero ships ${(hero.match(/<astro-island/g) ?? []).length} island instances`,
    ).toHaveLength(1);

    // The retired compact fallback: an `<img>` swapped in under `md`, with the
    // island inside a `hidden md:block` wrapper — so a narrow viewport received
    // the island's markup and could never hydrate it. One instance, visible at
    // every width, is what makes the whole subtree reachable instead.
    expect(hero, "the hero still ships a screenshot").not.toMatch(/<img\b/);
    expect(hero, "the hero still ships the retired query-editor screenshot").not.toContain(
      "Gridline query editor and data grid",
    );
    // Nothing between the hero and the island may be display:none at any width:
    // the retired arrangement wrapped the island in `hidden md:block` and put
    // the screenshot in the other half of the swap.
    const beforeIsland = hero.slice(0, hero.indexOf("<astro-island"));
    const wrapperClasses = classTokens(beforeIsland);
    expect(wrapperClasses, "the island's wrapper is display:none at some width").not.toContain(
      "hidden",
    );
    expect(
      wrapperClasses.filter((token) => token.endsWith(":hidden")),
      "the island's wrapper is display:none at some breakpoint",
    ).toEqual([]);

    // The replica window's shape is CSS on the served markup, so its space is
    // reserved before any script runs: the ratio floor (`min-height: 9/16 of the
    // window's width`) and the phone floor are both classes in the served markup,
    // so the window is at least as tall before hydration as after it. A height
    // only a script could set would reserve a different amount, and the page would
    // shift when the island arrived.
    expect(hero, "the replica window reserves no shape in the served markup").toContain(
      "min-h-[calc(100cqw*9/16)]",
    );
    expect(hero, "the replica window has no phone height floor").toContain("max-md:min-h-[34rem]");
  });

  it("names the tour for assistive technology without a script", () => {
    const hero = heroMarkup();
    expect(hero).toContain('aria-label="Guided tour"');
  });

  /**
   * The served hero is the Home stop, and in the application Home is a whole
   * screen: `App.tsx` renders `HomeScreen` with no shell, and the rail belongs to
   * the DB viewer. So the first paint carries no rail — the replica draws it when
   * a visitor leaves Home (`hero/ReplicaRail.tsx`), which is a hydrated state and
   * deliberately not in the served markup. The rail's own labelling and contents
   * are held by `tour/ReplicaRail.test.tsx`.
   */
  it("serves the Home stop without the DB viewer's rail", () => {
    const hero = heroMarkup();
    expect(hero, "the served Home screen draws a navigation rail").not.toContain(
      'aria-label="Demo replica navigation"',
    );
    expect(hero, "the served hero does not show the Home panel").toContain("Home panel");
  });
});

describe.skipIf(!built && !required)("the tour container is named for what it holds", () => {
  it("wraps the island in the tour stage", () => {
    const container = tourContainer();
    expect(
      container,
      `the served hero has no <div class=".${TOUR_CONTAINER}">, so the element the reveal and the animation name cannot be found`,
    ).not.toBeNull();
    expect(
      container?.inner,
      `the island is not inside .${TOUR_CONTAINER}`,
    ).toContain("<astro-island");
    expect(
      container?.classes,
      `the island's wrapper still carries .${RETIRED_CONTAINER}, which describes nothing in the hero any more`,
    ).not.toContain(RETIRED_CONTAINER);

    // One element, not a class sprinkled on the page: the script reveals the
    // element it finds by this name, and a second match would reveal the wrong one.
    const named = served.match(new RegExp(`class="[^"]*\\b${TOUR_CONTAINER}\\b`, "g")) ?? [];
    expect(named, `.${TOUR_CONTAINER} appears on ${named.length} elements in the served page`).toHaveLength(
      1,
    );
  });

  it("is the class the stylesheet animates and the script reveals", () => {
    expect(landingScript, "dist/landing.js is missing").not.toBe("");
    expect(
      landingScript,
      `landing.js does not reveal .${TOUR_CONTAINER}, so the tour never enters`,
    ).toMatch(new RegExp(`querySelector\\(\\s*["']\\.${TOUR_CONTAINER}["']\\s*\\)`));
    expect(landingScript, "landing.js does not add the reveal class").toContain("is-revealed");

    // The base-state reveal: the shared entrance rule names it, and the tour
    // keeps its own longer beat.
    expect(
      declarationsFor(css, `.${TOUR_CONTAINER}.is-revealed`).some((body) =>
        /animation\s*:/.test(body),
      ),
      `the served stylesheet does not play an entrance on .${TOUR_CONTAINER}.is-revealed`,
    ).toBe(true);
    expect(
      declarationsFor(css, `.${TOUR_CONTAINER}.is-revealed`).some((body) =>
        /animation-duration\s*:/.test(body),
      ),
      `the tour container does not keep its own animation duration, so its reveal is the hero's beat`,
    ).toBe(true);

    // And reduced motion still turns it off rather than shortening it.
    const reduced = atRuleBodies(css, /@media[^{]*prefers-reduced-motion:\s*reduce[^{]*\{/g);
    expect(reduced, "the stylesheet has no prefers-reduced-motion: reduce block").not.toHaveLength(0);
    expect(
      reduced.some((block) =>
        declarationsFor(block, `.${TOUR_CONTAINER}.is-revealed`).some((body) =>
          /animation\s*:\s*none/.test(body),
        ),
      ),
      `reduced motion does not suppress the .${TOUR_CONTAINER} entrance`,
    ).toBe(true);
  });

  /**
   * The finding this closes: the class said "screenshot" for two tickets after
   * the last screenshot left the hero. Nothing served and nothing live may say
   * it again, and the check reads every direction the name travels — the page,
   * the stylesheet, the script, and the sources they are built from.
   */
  it("leaves no served page, script, stylesheet or live source calling the container a screenshot", () => {
    const servedText = [
      ...servedPages(),
      ...servedScripts(),
      { what: "the served stylesheet", text: css },
    ];
    for (const source of servedText) {
      expect(source.text, `${source.what} still refers to .${RETIRED_CONTAINER}`).not.toContain(
        RETIRED_CONTAINER,
      );
    }

    for (const source of liveSources()) {
      expect(source.text, `${source.what} still refers to .${RETIRED_CONTAINER}`).not.toContain(
        RETIRED_CONTAINER,
      );
    }
  });
});
