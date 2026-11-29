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
 * value and the ratio, so a green run cannot be the check measuring nothing. The
 * light theme's accent (`#d97706`, 3.05:1 on the canvas and 2.67:1 on the
 * promoted download card) is fed back the same way — it is the defect that made
 * this checker cover accent-coloured text at all.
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

  it("measures every colour the site paints text with, on every surface, in both themes", () => {
    expect(report.readings.length).toBe(TEXT_TIERS.length * TEXT_SURFACES.length * 2);
    expect(TEXT_TIERS.map((tier) => tier.property)).toContain("--text-subtle");
    // The accent is text on this site — the eyebrows, the download card's machine
    // label and the build switches — so it is measured like the grey weights.
    expect(TEXT_TIERS.map((tier) => tier.property)).toContain("--accent");
    expect(TEXT_SURFACES.map((surface) => surface.role).join("\n")).toContain("promoted build card");
  });

  it("measures accent-coloured text on every surface, in both themes", () => {
    const accent = report.readings.filter((reading) => reading.tier === "--accent");
    expect(accent).toHaveLength(TEXT_SURFACES.length * 2);
    for (const reading of accent) {
      expect(
        reading.ratio,
        `${reading.theme}: accent text on ${reading.surface} measures ${reading.ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    }
    // Light is the theme that failed, and the promoted card is the surface that
    // failed hardest: if those two readings are not here, the fix is unproven.
    const lightOnCard = accent.find((reading) => reading.theme === "light" && /promoted build card/.test(reading.surface));
    expect(lightOnCard, "the light theme's accent is not measured on the promoted download card").toBeDefined();
    expect(lightOnCard!.ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("keeps the accent out of the weight hierarchy, which is about rank", () => {
    // A colour beside three weights is not a fourth weight: the gap rule must not
    // demand the accent sit 0.25 below tertiary copy (in light it is *stronger*,
    // and meant to be). Doctoring the accent to exactly `--text-muted`'s value
    // proves the skip: a ranked colour there would be reported as flattened.
    const sameAsMuted = parseStylesheetTokens(withToken(GLOBAL_CSS, "dark", "--accent", "rgba(255, 255, 255, 0.55)"));
    const flat = checkTextContrast(sameAsMuted);
    expect(flat.problems.join("\n")).not.toMatch(/--accent .* is not 0\.25 below/);
    expect(report.problems.join("\n")).not.toMatch(/--accent .* is not 0\.25 below/);
  });

  it("does not measure the accent as decoration, which is not text", () => {
    // `--accent-decoration` paints the tour's progress dot and the replica rail's
    // focus ring. Feeding the value that fails as *text* back into the decoration
    // must change nothing here: WCAG's 3:1 non-text rule is a different question,
    // and a checker that gated a ring would push the fix into restyling the brand.
    const doctored = parseStylesheetTokens(withToken(GLOBAL_CSS, "light", "--accent-decoration", "#f59e0b"));
    expect(doctored.light["--accent-decoration"]).toBe("#f59e0b");
    expect(checkTextContrast(doctored).problems).toEqual([]);
    expect(TEXT_TIERS.map((tier) => tier.property)).not.toContain("--accent-decoration");
  });

  it("reads the light theme's accent and decoration as two different values, and says why", () => {
    // If the split collapsed back into one token, the fix would either restyle the
    // brand or stop clearing AA. The proof that it is a real split, without
    // restating the palette here: the decoration's value is *not* readable as text.
    expect(lightValue("--accent")).not.toBe(lightValue("--accent-decoration"));
    const collapsed = parseStylesheetTokens(
      withToken(GLOBAL_CSS, "light", "--accent", lightValue("--accent-decoration")),
    );
    expect(checkTextContrast(collapsed).problems.join("\n")).toMatch(/light: --accent \(accent-coloured text\)/);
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
  it("reports the light accent this site shipped, naming the value and the ratio", () => {
    const doctored = parseStylesheetTokens(withToken(GLOBAL_CSS, "light", "--accent", "#d97706"));
    const problems = checkTextContrast(doctored).problems.join("\n");

    expect(problems).toMatch(
      /light: --accent \(accent-coloured text\) is #d97706 on the canvas — rgb\(217, 119, 6\) on rgb\(250, 250, 250\) measures 3\.05:1, below the 4\.5:1/,
    );
    expect(problems).toMatch(
      /light: --accent \(accent-coloured text\) is #d97706 on an elevated surface \(the promoted build card\) — rgb\(217, 119, 6\) on rgb\(235, 235, 235\) measures 2\.67:1, below the 4\.5:1/,
    );
    // And only the light theme: the dark value was always readable.
    expect(new Set(checkTextContrast(doctored).problems.map((problem) => problem.split(":")[0]))).toEqual(
      new Set(["light"]),
    );
  });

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
