import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The Demo Replica at a phone width, judged on the served artifact.
 *
 * The structural half of this contract — the rail's two layouts, the grid's
 * narrow column step, the absence of an inline pixel width on a cell — is a
 * component test (`src/components/hero/replica-narrow.test.tsx`, in jsdom, where
 * the tour's panels can render). This file is the half that has to read what the
 * build emitted:
 *
 * 1. **The window's shape is a ratio floor.** 16:9 of a 342px window is 192px,
 *    which cannot hold a panel's toolbar and a row of data, so below `md` the
 *    window carries a phone floor (`max-md:min-h-[34rem]`); above it the 16:9
 *    ratio of the window's own width (`min-h-[calc(100cqw*9/16)]`) is the floor
 *    and the height is content-driven, so the frame never cuts a panel's content
 *    (a card, a row) that the ratio box was too short to hold.
 * 2. **The two grid modes stay a pair.** A phone's live replica keeps the app's
 *    horizontal scroller and fades the edge it scrolls past; the served copies are
 *    `inert`, take no pointer input, and therefore cannot scroll — they show the
 *    columns that fit. One rule without the other is either a scroller nobody can
 *    reach or a table with columns missing.
 *
 * What neither half can see is the geometry: that was measured in a browser
 * (Chrome 148, 390×844) — zero descendants outside their container's box on every
 * tour stop apart from React Flow's pannable diagram, and zero in the Features and
 * timeline copies.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The emitted stylesheet, as the browser is served it. */
function emittedCss(): string {
  const html = readFileSync(BUILT_INDEX, "utf8");
  return [...html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)]
    .map((match) => match[1])
    .map((url) => {
      try {
        return readFileSync(join(DIST, url.replace(/^\//, "")), "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");
}

describe.skipIf(!built && !required)(`the replica at a phone width (${BUILD_HINT})`, () => {
  it("serves the window with a ratio for a desktop and a floor for a phone", () => {
    const html = readBuiltPage();
    const tag = /<div[^>]*data-replica-window[^>]*>/.exec(html)?.[0] ?? "";
    expect(tag, "the served page has no Demo Replica window").not.toBe("");
    expect(tag, "the window lost its 16:9 floor").toContain("min-h-[calc(100cqw*9/16)]");
    expect(tag, "the window has no phone height floor").toContain("max-md:min-h-[");
  });

  it("keeps the live replica's fading scroller and the copies' fit-to-width rule", () => {
    const css = emittedCss();
    expect(css.length, "no emitted stylesheet was found").toBeGreaterThan(1000);
    expect(css, "the live grid's right-edge fade is gone").toMatch(
      /\[data-replica-window\][^{]*\[role=grid\][^{]*\{[^}]*mask-image/,
    );
    expect(css, "the inert copies' fit-to-width rule is gone").toMatch(
      /\[inert\][^{]*\[role=grid\][^{]*\[role=row\][^{]*\{[^}]*min-width:\s*0/,
    );
  });
});
