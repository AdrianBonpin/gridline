import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WWW_ROOT } from "./builtSite";
import { parseStylesheetTokens } from "./designScale";
import {
  AA_NORMAL_TEXT,
  CONTROL_LABELS,
  MINIMUM_TIER_GAP,
  REPLICA_TEXT_SURFACES,
  REPLICA_TEXT_TIERS,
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
 * promoted download card) and the dark theme's three under-AA pairs (white on
 * `#3b82f6` at 3.68:1, the replica's accent labels at 3.83:1, its line numbers at
 * 2.92:1) are fed back the same way.
 *
 * Two more families are measured here, each by its own declared table:
 *
 * - **The primary action's label** is a *pair* (`CONTROL_LABELS`): white on the
 *   button's own fill. A cross product cannot express it — the page's text tokens
 *   are never painted on the button and the label is never painted on the page —
 *   so it is measured as the pair it is, hover state included.
 * - **The Demo Replica's text** is read from `src/styles/replica.css`, whose dark
 *   theme is its `@theme` block rather than a `:root` rule, and is measured on the
 *   *application's* three surfaces (`REPLICA_TEXT_SURFACES`). The replica is a
 *   declared exemption from the site's scale; its text is not a picture of text,
 *   so it is not exempt from being readable.
 */

const GLOBAL_CSS = readFileSync(join(WWW_ROOT, "src/styles/global.css"), "utf8");
const stylesheet = parseStylesheetTokens(GLOBAL_CSS);
const report = checkTextContrast(stylesheet);

const REPLICA_CSS = readFileSync(join(WWW_ROOT, "src/styles/replica.css"), "utf8");
const replicaStylesheet = parseStylesheetTokens(REPLICA_CSS);
/**
 * The replica's two themes: the app's palette lives in its `@theme` block (there is
 * no `:root` rule in that file), and `.light` overrides it exactly as the app's
 * `:root.light` does.
 */
const replicaTokens = { root: replicaStylesheet.theme, light: replicaStylesheet.light };
const replicaReport = checkTextContrast(replicaTokens, {
  tiers: REPLICA_TEXT_TIERS,
  surfaces: REPLICA_TEXT_SURFACES,
  // A filled control is the site's, not the replica's.
  controls: [],
});

/**
 * Rewrite one token in one theme's block, so a doctored stylesheet can be measured
 * through the same path as the real one.
 */
function withToken(css: string, theme: ThemeName, property: string, value: string): string {
  const lightBlock = css.indexOf("html.light");
  expect(lightBlock, "the stylesheet no longer declares an html.light block").toBeGreaterThan(0);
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
    // The weights and the surfaces, plus the filled control's label on its two fills.
    expect(report.readings.length).toBe(TEXT_TIERS.length * TEXT_SURFACES.length * 2 + CONTROL_LABELS.length * 2);
    expect(TEXT_TIERS.map((tier) => tier.property)).toContain("--text-subtle");
    // The accent is text on this site — the eyebrows, the download card's machine
    // label and the build switches — so it is measured like the grey weights.
    expect(TEXT_TIERS.map((tier) => tier.property)).toContain("--accent");
    expect(TEXT_SURFACES.map((surface) => surface.role).join("\n")).toContain("promoted build card");
  });

  it("measures the primary action's label on the fill it is painted on, hover included", () => {
    const labels = report.readings.filter((reading) => reading.tier === "--on-primary");
    expect(labels.map((reading) => reading.surface).sort()).toEqual(
      [...CONTROL_LABELS.map((control) => control.role), ...CONTROL_LABELS.map((control) => control.role)].sort(),
    );
    for (const reading of labels) {
      expect(
        reading.ratio,
        `${reading.theme}: ${reading.value} on ${reading.surface} measures ${reading.ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    }
    // The dark theme is the one that failed, and its fill is the reading that has
    // to be here: white on the button, measured against the button's own colour.
    const darkFill = labels.find((reading) => reading.theme === "dark" && reading.surface === "the primary action's fill");
    expect(darkFill, "the dark theme's primary label is not measured against its fill").toBeDefined();
    expect(darkFill!.ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    // And the fill is its own token: `--primary` still paints links, the nav
    // underline and focus rings, and darkening it would have repainted all of them.
    expect(stylesheet.root["--primary-fill"]).not.toBe(stylesheet.root["--primary"]);
    expect(CONTROL_LABELS.map((control) => control.fill)).toContain("--primary-fill-hover");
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

/**
 * The replica's text, read from `replica.css` and measured on the application's
 * surfaces.
 *
 * The replica is a declared exemption from the site's *scale* — it paints the
 * desktop app's palette, because the point is that it looks like the software —
 * but its text is text a visitor reads, and the review that produced this file
 * found it failing exactly where the light theme had just been fixed: accent
 * labels at 3.83:1 on the app's canvas and 3.50:1 on a raised one, and the SQL
 * gutter's line numbers at 2.92:1.
 */
describe("the Demo Replica's text, measured from replica.css", () => {
  it("reads the app's declared values, not a copy of them", () => {
    for (const reading of replicaReport.readings) {
      const declared =
        reading.theme === "dark"
          ? replicaStylesheet.theme[reading.tier]
          : (replicaStylesheet.light[reading.tier] ?? replicaStylesheet.theme[reading.tier]);
      expect(reading.value, `${reading.theme} ${reading.tier} was not read from replica.css`).toBe(declared);
    }
  });

  it("measures the app's text on the app's three surfaces, in both themes", () => {
    expect(replicaReport.readings.length).toBe(REPLICA_TEXT_TIERS.length * REPLICA_TEXT_SURFACES.length * 2);
    expect(REPLICA_TEXT_SURFACES.map((surface) => surface.role)).toEqual([
      "the app's canvas",
      "the app's surface",
      "the app's raised surface",
    ]);
    // The accent as **text** is measured; the accent as a **fill** is not, for the
    // same reason `--accent-decoration` is not: a fill is a shape, and WCAG's 3:1
    // non-text rule is a different question with a different answer.
    expect(REPLICA_TEXT_TIERS.map((tier) => tier.property)).toContain("--color-accent-muted");
    expect(REPLICA_TEXT_TIERS.map((tier) => tier.property)).not.toContain("--color-accent");
  });

  it("clears WCAG AA on every surface, in both themes", () => {
    // A failure message names the theme, the token, the surface and the ratio, so
    // the expectation needs no commentary of its own.
    expect(replicaReport.problems).toEqual([]);
    const weakest = Math.min(...replicaReport.readings.map((reading) => reading.ratio));
    expect(weakest).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
  });

  it("keeps the light theme readable without touching it", () => {
    // The dark theme is the one that failed, and the light theme's accent text is
    // the app's own accent — so the light readings are the ones that must already
    // have been passing. Nothing about the light theme's accent or line numbers
    // moved; only the dark values did.
    const light = replicaReport.readings.filter((reading) => reading.theme === "light");
    expect(light).toHaveLength(REPLICA_TEXT_TIERS.length * REPLICA_TEXT_SURFACES.length);
    for (const reading of light) {
      expect(
        reading.ratio,
        `light: ${reading.tier} on ${reading.surface} measures ${reading.ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    }
    // And the light accent-as-text is the app's accent, unchanged: the two values
    // are the same colour there (the light block declares neither `--color-accent`
    // nor a different accent, exactly as the app's `:root.light` does not), so no
    // light appearance moved with this fix.
    expect(replicaStylesheet.light["--color-accent-muted"]).toBe(replicaStylesheet.theme["--color-accent"]);
  });

  it("reports the accent labels this replica painted, naming the token, the surface and the ratio", () => {
    // The defect: 10–14px accent labels painted with `--color-accent` itself, the
    // app's *fill*. Fed back through the same path, it has to fail in dark — and
    // only in dark, because `#2563EB` on the app's light surfaces is 4.95–4.70:1.
    const doctored = parseStylesheetTokens(withToken(REPLICA_CSS, "dark", "--color-accent-muted", "#2563EB"));
    const problems = checkTextContrast(
      { root: doctored.theme, light: doctored.light },
      { tiers: REPLICA_TEXT_TIERS, surfaces: REPLICA_TEXT_SURFACES, controls: [] },
    ).problems.join("\n");

    expect(problems).toMatch(
      /dark: --color-accent-muted \(the app's accent-coloured text\) is #2563EB on the app's canvas — rgb\(37, 99, 235\) on rgb\(10, 10, 11\) measures 3\.83:1, below the 4\.5:1/,
    );
    expect(problems).toMatch(
      /dark: --color-accent-muted \(the app's accent-coloured text\) is #2563EB on the app's raised surface — rgb\(37, 99, 235\) on rgb\(39, 39, 42\) measures 2\.88:1, below the 4\.5:1/,
    );
    expect(new Set(
      checkTextContrast(
        { root: doctored.theme, light: doctored.light },
        { tiers: REPLICA_TEXT_TIERS, surfaces: REPLICA_TEXT_SURFACES, controls: [] },
      ).problems.map((problem) => problem.split(":")[0]),
    )).toEqual(new Set(["dark"]));
  });

  it("reports the line numbers the app ships in dark, naming the surface and the ratio", () => {
    // The app's Monaco gutter colour, `#5b5b5e`: present in the app, 2.92:1 on the
    // app's canvas. It is the value the replica used to paint.
    const doctored = parseStylesheetTokens(withToken(REPLICA_CSS, "dark", "--color-editor-line-number", "#5b5b5e"));
    const problems = checkTextContrast(
      { root: doctored.theme, light: doctored.light },
      { tiers: REPLICA_TEXT_TIERS, surfaces: REPLICA_TEXT_SURFACES, controls: [] },
    ).problems.join("\n");

    expect(problems).toMatch(
      /dark: --color-editor-line-number \(the editor's line numbers\) is #5b5b5e on the app's canvas — rgb\(91, 91, 94\) on rgb\(10, 10, 11\) measures 2\.92:1, below the 4\.5:1/,
    );
  });
});

describe("the primary action's label fails the check on the fill this site used", () => {
  it("reports white on #3b82f6, naming the pair and the ratio", () => {
    const doctored = parseStylesheetTokens(withToken(GLOBAL_CSS, "dark", "--primary-fill", "#3b82f6"));
    const problems = checkTextContrast(doctored).problems.join("\n");
    expect(problems).toMatch(
      /dark: --on-primary \(the label on the primary action's fill\) is #ffffff — rgb\(255, 255, 255\) on rgb\(59, 130, 246\) measures 3\.68:1, below the 4\.5:1/,
    );
  });

  it("measures the hover fill too, so a label cannot be readable only until the pointer arrives", () => {
    // The dark theme's `--primary-hover` is *lighter* than its `--primary`, which is
    // right for a link and wrong for a filled button: white on it is 2.53:1.
    const doctored = parseStylesheetTokens(withToken(GLOBAL_CSS, "dark", "--primary-fill-hover", "#60a5fa"));
    const problems = checkTextContrast(doctored).problems.join("\n");
    expect(problems).toMatch(
      /dark: --on-primary \(the label on the primary action's hover fill\) is #ffffff — rgb\(255, 255, 255\) on rgb\(96, 165, 250\) measures 2\.54:1, below the 4\.5:1/,
    );
  });
});
