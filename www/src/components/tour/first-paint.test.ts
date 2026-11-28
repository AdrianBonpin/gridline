import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOUR_STOPS } from "./stops";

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
 * Skips itself on a checkout that has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1`
 * makes a missing build a failure instead.
 */
const required = process.env.GRIDLINE_REQUIRE_BUILT_SITE === "1";

const WWW_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DIST = join(WWW_ROOT, "dist");
const BUILT_INDEX = join(DIST, "index.html");
const built = existsSync(BUILT_INDEX);

const html = built ? readFileSync(BUILT_INDEX, "utf8") : "";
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

describe.skipIf(!built && !required)("the guided tour is in the served markup", () => {
  it("the production build exists", () => {
    expect(
      built,
      `${BUILT_INDEX} is missing — run \`bun run build:www\` before the tests`,
    ).toBe(true);
  });

  it("serves every stop's label and the first stop's caption, with no script having run", () => {
    const hero = heroMarkup();
    expect(hero, "the served page has no #hero header").not.toBe("");

    for (const stop of TOUR_STOPS) {
      expect(hero, `the served hero never names the "${stop.label}" stop`).toContain(stop.label);
    }
    const first = TOUR_STOPS[0];
    expect(hero, "the first stop's caption exists only after hydration").toContain(first.caption);
    expect(hero, "the scripted next stop is not in the served markup").toContain(
      `Next: ${TOUR_STOPS[1]?.label}`,
    );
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

    // And the compact layout is the same instance: the rail's destination labels
    // are shown on a narrow viewport and dropped when the rail becomes the
    // application's icon column.
    expect(hero, "the replica's compact rail is not in the served markup").toContain("md:hidden");
  });

  it("names the tour for assistive technology without a script", () => {
    const hero = heroMarkup();
    expect(hero).toContain('aria-label="Guided tour"');
    expect(hero, "the replica's own navigation is not labelled").toContain(
      'aria-label="Demo replica navigation"',
    );
  });
});
