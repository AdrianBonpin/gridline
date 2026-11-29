import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WWW_ROOT } from "./builtSite";
import { parseStylesheetTokens } from "./designScale";
import {
  AA_NORMAL_TEXT,
  MINIMUM_TIER_GAP,
  TEXT_SURFACES,
  TEXT_TIERS,
  checkTextContrast,
  composite,
  contrastRatio,
  parseColour,
  type ThemeName,
} from "./textContrast";

/**
 * Text contrast, measured from the tokens `global.css` declares.
 *
 * The check this file backs is a **measured** one, not a copied table: it parses
 * the stylesheet (`parseStylesheetTokens`, the same reader `designScale.test.ts`
 * uses), composites each text token onto the surfaces the site paints text on, and
 * fails under 4.5:1. Nothing about the palette is restated here, so the tokens stay
 * the single source of truth and the design authority stays `DESIGN.md`.
 *
 * The doctored-input cases at the bottom are the point of the whole file: the
 * value this site actually shipped (`--text-subtle` at 35%, 3.15:1 in dark and
 * 2.43:1 in light) is fed back through the same code and has to fail, naming the
 * value and the ratio, so a green run cannot be the check measuring nothing.
 */

const GLOBAL_CSS = readFileSync(join(WWW_ROOT, "src/styles/global.css"), "utf8");
const stylesheet = parseStylesheetTokens(GLOBAL_CSS);
const report = checkTextContrast(stylesheet);

/**
 * Rewrite one token in one theme's block, so a doctored stylesheet can be measured
 * through the same path as the real one.
 */
function withToken(css: string, theme: ThemeName, property: string, value: string): string {
  const lightBlock = css.indexOf("html.light");
  expect(lightBlock, "global.css no longer declares an html.light block").toBeGreaterThan(0);
  const rewrite = (block: string): string => {
    const declaration = new RegExp(`(${property}:\\s*)[^;]+;`);
    expect(block, `the theme does not declare ${property}`).toMatch(declaration);
    return block.replace(declaration, `$1${value};`);
  };
  return theme === "dark"
    ? rewrite(css.slice(0, lightBlock)) + css.slice(lightBlock)
    : css.slice(0, lightBlock) + rewrite(css.slice(lightBlock));
}

/** The light theme's value for a token: its override, or the `:root` value it inherits. */
const lightValue = (property: string): string => stylesheet.light[property] ?? stylesheet.root[property];

describe("the contrast arithmetic", () => {
  it("computes WCAG ratios on known pairs", () => {
    // Black on white is the 21:1 maximum; #767676 on white is the classic AA edge.
    expect(contrastRatio(parseColour("#000000")!, parseColour("#ffffff")!)).toBeCloseTo(21, 1);
    expect(contrastRatio(parseColour("#767676")!, parseColour("#ffffff")!)).toBeCloseTo(4.54, 1);
  });

  it("composites a translucent colour into the pixel a browser paints", () => {
    const half = composite(parseColour("rgba(255, 255, 255, 0.5)")!, parseColour("#000000")!);
    expect(Math.round(half.r * 255)).toBe(128);
    expect(half.a).toBe(1);
  });

  it("refuses a value it cannot read instead of passing it", () => {
    expect(parseColour("color-mix(in srgb, white 40%, black)")).toBeNull();
    expect(parseColour("rgba(255, 255, 255, 0.4)")).not.toBeNull();
  });
});

describe("the site's text, measured from the tokens the stylesheet declares", () => {
  it("reads the declared values, not a copy of them", () => {
    for (const reading of report.readings) {
      const declared =
        reading.theme === "dark" ? stylesheet.root[reading.tier] : lightValue(reading.tier);
      expect(reading.value, `${reading.theme} ${reading.tier} was not read from global.css`).toBe(declared);
    }
  });

  it("measures every text weight on every surface, in both themes", () => {
    expect(report.readings.length).toBe(TEXT_TIERS.length * TEXT_SURFACES.length * 2);
    expect(TEXT_TIERS.map((tier) => tier.property)).toContain("--text-subtle");
  });

  it("measures the composited surface, not the raw alpha", () => {
    // Dark `--text-subtle` is one value, and it does not measure the same on a
    // transparent canvas and on a 4% white veil: if it did, the surface would not
    // be part of the measurement at all.
    const onCanvas = report.readings.find(
      (reading) => reading.theme === "dark" && reading.tier === "--text-subtle" && reading.surface === "the canvas",
    );
    const onSurface = report.readings.find(
      (reading) => reading.theme === "dark" && reading.tier === "--text-subtle" && reading.surface === "a quiet surface",
    );
    expect(onCanvas).toBeDefined();
    expect(onSurface).toBeDefined();
    expect(onCanvas!.background).not.toBe(onSurface!.background);
    expect(onCanvas!.ratio).not.toBe(onSurface!.ratio);
  });

  it("clears WCAG AA on every surface, in both themes, and keeps the tiers apart", () => {
    // The failure message already names the theme, the token, the value, the
    // surface and the ratio, so the expectation needs no commentary of its own.
    expect(report.problems).toEqual([]);
    expect(AA_NORMAL_TEXT).toBe(4.5);
    expect(MINIMUM_TIER_GAP).toBeGreaterThan(0);
  });

  it("leaves the weakest tier above the AA floor with room to spare", () => {
    const weakest = Math.min(...report.readings.map((reading) => reading.ratio));
    expect(weakest).toBeGreaterThanOrEqual(AA_NORMAL_TEXT + 0.25);
  });
});

describe("a dimmed token fails the check", () => {
  it("reports the 35% this site used to ship, naming the value and the ratio", () => {
    const doctored = parseStylesheetTokens(
      withToken(withToken(GLOBAL_CSS, "dark", "--text-subtle", "rgba(255, 255, 255, 0.35)"), "light", "--text-subtle", "rgba(0, 0, 0, 0.35)"),
    );
    const dimmed = checkTextContrast(doctored);
    const problems = dimmed.problems.join("\n");

    expect(problems, "a 35% tertiary weight must not pass").toContain("--text-subtle");
    expect(problems).toMatch(
      /dark: --text-subtle \(tertiary copy\) is rgba\(255, 255, 255, 0\.35\) on the canvas — rgb\(96, 96, 96\) on rgb\(10, 10, 10\) measures 3\.1\d:1, below the 4\.5:1/,
    );
    expect(problems).toMatch(
      /light: --text-subtle \(tertiary copy\) is rgba\(0, 0, 0, 0\.35\) on a quiet surface — rgb\(1\d\d, 1\d\d, 1\d\d\) on rgb\(2\d\d, 2\d\d, 2\d\d\) measures 2\.[34]\d:1, below the 4\.5:1/,
    );
  });

  it("names the theme that was dimmed, and only that theme", () => {
    const onlyLightDimmed = parseStylesheetTokens(
      withToken(GLOBAL_CSS, "light", "--text-subtle", "rgba(0, 0, 0, 0.35)"),
    );
    const dimmed = checkTextContrast(onlyLightDimmed);
    const failingThemes = new Set(dimmed.problems.map((problem) => problem.split(":")[0]));
    expect([...failingThemes]).toEqual(["light"]);
  });

  it("catches a tertiary weight collapsed into the secondary one", () => {
    const collapsed = parseStylesheetTokens(withToken(GLOBAL_CSS, "dark", "--text-subtle", "rgba(255, 255, 255, 0.55)"));
    const flat = checkTextContrast(collapsed);
    expect(flat.problems.join("\n")).toMatch(/--text-subtle .* is not 0\.25 below --text-muted/);
  });

  it("catches a token it cannot read, instead of passing it", () => {
    const unreadable = parseStylesheetTokens(withToken(GLOBAL_CSS, "dark", "--text-subtle", "oklch(0.7 0 0)"));
    const broken = checkTextContrast(unreadable);
    expect(broken.problems.join("\n")).toContain('--text-subtle is "oklch(0.7 0 0)"');
  });
});
