import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * **Every replica instance paints the palette of the theme the site is in, and
 * the app's literal colour steps are the half the app's token switch does not
 * cover.**
 *
 * `src/styles/replica.css` re-values the desktop application's *tokens* under
 * `html.light` (`--color-canvas`, `--color-text`, …), and most of the app is
 * written in them. The rest of it is not: its syntax highlighting, its environment
 * badges and its danger colours are Tailwind palette steps written literally —
 * `text-blue-400` for a keyword, `text-amber-300` for a string literal,
 * `text-emerald-400` for a type name and for the `Development` badge,
 * `text-red-400` for a destructive hint. Those resolve `var(--color-<step>)`, and
 * the app never re-values them, because it is dark-first.
 *
 * On the app's light surfaces the dark-theme steps measured 1.39:1 (amber-300 on
 * the canvas — "a broken screenshot rather than syntax highlighting"), 1.61:1 (the
 * `Development` badge), 1.86–1.94:1 (emerald-400 type names) and 2.53:1 (blue-400
 * keywords). So the replica re-values those steps for the light theme, keeps every
 * hue family, and clears WCAG AA on all three of the app's light surfaces.
 *
 * **The invariants this file holds:**
 *
 * 1. **Seven instances, one scope.** The hero's window and the six timeline cards
 *    all carry `replica-theme`; nothing renders a panel outside it, and the hero's
 *    window is still interactive (not `inert`, not `aria-hidden`). The Features
 *    section used to serve two more copies; it points at the tour instead of
 *    staging the demonstration a third time, so the timeline's six steps are the
 *    page's only static copies.
 * 2. **The re-valuation reaches every panel.** The light block declares each of
 *    the seven steps the replica's markup actually paints.
 * 3. **The dark palette is untouched.** Each step still has exactly the value
 *    Tailwind emitted for the app (`oklch(…)`, unchanged) and exactly one
 *    override, which is the light one. That is what keeps the hero's dark pixels
 *    identical: the same class strings resolve to the same values they always did.
 * 4. **The light values clear AA.** Measured here, from the served stylesheet,
 *    against the three light surfaces it declares — not asserted from a table in a
 *    comment.
 * 5. **The translucent steps keep their shape.** `/50`, `/60` and `/70` on
 *    `--color-text-muted` are re-expressed in the light theme at the alpha that
 *    reproduces their dark-theme contrast, because a translucent black over a light
 *    surface loses far more than a translucent white over a dark one: the same
 *    percentages measured 1.94 / 2.22 / 2.68:1 in light against 2.71 / 3.03 /
 *    4.26:1 in dark.
 *
 * What this file cannot see is the browser: that the re-valued steps are what the
 * panels actually paint (measured in Chrome 148 on the served page, in both themes,
 * in the hero and in every copy: amber-300 13.68:1 → 6.79:1, blue-400 7.49 → 6.42,
 * emerald-400 10.21 → 5.25, the `Development` badge 6.53 → 4.54, `/50` 2.71 → 2.68,
 * `/60` 3.03 → 3.10, `/70` 4.26 → 4.28). Every one of those is the *same* value in
 * both themes' light-versus-dark pair, which is the point: the light palette is as
 * readable as the dark one, not merely different.
 *
 * It runs against `www/dist` and skips itself on a checkout that has not built;
 * `GRIDLINE_REQUIRE_BUILT_SITE=1` makes a missing build a failure instead.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();

/** The served landing page, and the same page without its comments. */
const html = readBuiltPage();
const served = html.replace(/<!--[\s\S]*?-->/g, "");

/** The emitted `_astro/*.css` files, concatenated. */
function servedCss(): string {
  const assets = join(DIST, "_astro");
  if (!existsSync(assets)) return "";
  return [...new Set([...html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map((m) => m[1]))]
    .map((url) => {
      try {
        return readFileSync(join(DIST, url.replace(/^\//, "")), "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");
}

const css = servedCss().replace(/\/\*[\s\S]*?\*\//g, "");

/** Every `<... class="…">` opening tag in the served page that carries a class. */
const classTags = [...served.matchAll(/<[a-zA-Z][^>]*\sclass="([^"]*)"[^>]*>/g)].map((m) => ({
  classes: m[1].split(/\s+/).filter(Boolean),
  tag: m[0],
}));

/** One emitted rule: its selector, its body, and the at-rules it sits inside. */
interface Rule {
  selector: string;
  body: string;
  atRules: string[];
}

/** The stylesheet as a flat list of rules, nested at-rules labelled. */
function readRules(source: string): Rule[] {
  const rules: Rule[] = [];
  const walk = (text: string, atRules: string[]): void => {
    let prelude = "";
    let index = 0;
    while (index < text.length) {
      const char = text[index];
      if (char === "{") {
        let depth = 1;
        let end = index + 1;
        while (end < text.length && depth > 0) {
          if (text[end] === "{") depth += 1;
          else if (text[end] === "}") depth -= 1;
          end += 1;
        }
        const body = text.slice(index + 1, end - 1);
        const head = prelude.trim();
        if (head.startsWith("@")) walk(body, [...atRules, head]);
        else if (head) rules.push({ selector: head, body, atRules });
        prelude = "";
        index = end;
        continue;
      }
      if (char === ";") {
        prelude = "";
        index += 1;
        continue;
      }
      prelude += char;
      index += 1;
    }
  };
  walk(source, []);
  return rules;
}

const rules = readRules(css);

/** A rule's declarations, as `property` → value. */
function declarations(rule: Rule): Array<[string, string]> {
  return rule.body
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()] as [
        string,
        string,
      ];
    });
}

/** Every declaration of the rules whose selector satisfies `matches`, merged. */
function declaredWhere(matches: (selector: string) => boolean): Map<string, string> {
  const found = new Map<string, string>();
  for (const rule of rules) {
    if (!matches(rule.selector)) continue;
    for (const [property, value] of declarations(rule)) found.set(property, value);
  }
  return found;
}

/**
 * The light palette: the block this change adds, scoped to the instances.
 *
 * Lightning CSS keeps a `color-mix()` declaration and adds a `@supports` twin; the
 * custom properties are plain, so one block is all there is.
 */
const lightPalette = declaredWhere((selector) => selector === "html.light .replica-theme");

/** The light theme's app tokens — the block `replica.css` declares for `html.light`. */
const lightTokens = declaredWhere(
  (selector) => selector === "html.light" && rules.some((rule) => rule.selector === selector && rule.body.includes("--color-canvas")),
);

/** The app's dark tokens, from the `@theme` block that declares them. */
const darkTokens = declaredWhere(
  (selector) =>
    /:root\b/.test(selector) &&
    rules.some((rule) => rule.selector === selector && rule.body.includes("--color-canvas:#0a0a0b")),
);

/**
 * The rules a translucent step's override emits, by the app's alpha.
 *
 * Two, and they are one declaration: Lightning CSS writes a plain fallback (the
 * colour it can compute at build time) and a `@supports` twin that keeps the
 * `color-mix()` against the *live* token. The mix is the declaration that matters,
 * and it is the one read below.
 */
const faintStep = (alpha: number): Rule[] =>
  rules.filter((rule) =>
    new RegExp(`html\\.light \\.replica-theme \\[class~=text-text-muted\\\\/${alpha}\\]`).test(
      rule.selector,
    ),
  );

/** The literal palette steps the replica's markup paints, and the hue they keep. */
const LITERAL_STEPS = [
  "amber-300", // a string literal in the app's SQL source block
  "amber-400", // the PK key, a favourite star, the change queue's badge
  "blue-400", // a SQL keyword
  "emerald-400", // a SQL type name, the Development badge, a success tick
  "purple-400", // a SQL number
  "red-400", // a destructive hint
  "red-500", // the same, as a fill and a hover
] as const;

/** The values Tailwind emitted for the app; the dark palette, unchanged. */
const DARK_STEPS: Record<(typeof LITERAL_STEPS)[number], string> = {
  "amber-300": "oklch(87.9% .169 91.605)",
  "amber-400": "oklch(82.8% .189 84.429)",
  "blue-400": "oklch(70.7% .165 254.624)",
  "emerald-400": "oklch(76.5% .177 163.223)",
  "purple-400": "oklch(71.4% .203 305.504)",
  "red-400": "oklch(70.4% .191 22.216)",
  "red-500": "oklch(63.7% .237 25.331)",
};

// ─── colour arithmetic ────────────────────────────────────

type Rgb = [number, number, number];

const fromHex = (hex: string): Rgb => {
  // The stylesheet writes both `#ffffff` (its own tokens) and `#fff` (the app's).
  const digits =
    hex.replace("#", "").length === 3
      ? [...hex.replace("#", "")].map((digit) => digit + digit).join("")
      : hex.replace("#", "");
  return [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16) / 255) as Rgb;
};

const toHex = (rgb: Rgb): string =>
  `#${rgb.map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0")).join("")}`;

const channel = (value: number): number =>
  value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);

const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** WCAG contrast, 1:1 to 21:1. */
function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** `fg` at `alpha` painted over `bg`, in sRGB the way a browser composites it. */
const over = (fg: Rgb, alpha: number, bg: Rgb): Rgb =>
  fg.map((value, at) => value * alpha + bg[at] * (1 - alpha)) as Rgb;

/** A declared `#rrggbb` token, or a failure naming the token. */
function token(tokens: Map<string, string>, name: string): Rgb {
  const value = tokens.get(name);
  if (!value || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) {
    throw new Error(`the served stylesheet declares no ${name} as a hex colour (got ${value})`);
  }
  return fromHex(value);
}

describe.skipIf(!built && !required)(`the replica follows the theme in both palettes (${BUILD_HINT})`, () => {
  it("scopes every replica instance, and leaves the hero interactive", () => {
    const scoped = classTags.filter((entry) => entry.classes.includes("replica-theme"));
    // The hero's window and the six timeline cards. A pass that found none would
    // prove nothing.
    expect(scoped.length, "the served page has no theme-scoped replica instance").toBe(7);

    const windowTag = served.match(/<div[^>]*data-replica-window[^>]*>/)?.[0] ?? "";
    expect(windowTag, "the live replica window carries no theme scope").toContain("replica-theme");
    expect(windowTag, "the live replica window was made inert").not.toMatch(/\binert\b/);
    expect(windowTag, "the live replica window was hidden from assistive technology").not.toContain(
      "aria-hidden",
    );

    // Every `inert` copy — the six served panels, one per timeline step — carries
    // the scope on its own wrapper, which is where the light values have to start
    // for the panel inside.
    const copies = [...served.matchAll(/<\w+\b[^>]*\binert\b[^>]*>/g)].map((m) => m[0]);
    expect(copies.length, "the served page has no inert copies").toBe(6);
    for (const copy of copies) {
      expect(copy, `a copy is outside the light palette's scope: ${copy.slice(0, 90)}`).toContain(
        "replica-theme",
      );
    }
  });

  it("re-values every literal step the panels paint, for the light theme", () => {
    expect(lightPalette.size, "no light palette block in the served stylesheet").toBeGreaterThan(0);
    for (const step of LITERAL_STEPS) {
      const value = lightPalette.get(`--color-${step}`);
      expect(value, `the light palette re-values no --color-${step}`).toBeTruthy();
      expect(value, `--color-${step}'s light value is not a plain hex colour`).toMatch(
        /^#[0-9a-f]{6}$/,
      );
    }
  });

  it("leaves the app's dark palette exactly as Tailwind emitted it", () => {
    // Two declarations per step: the `@theme` value the app declares, and the
    // single light override. A third would be a dark-theme change, which would move
    // the hero's dark pixels — the thing this contract exists to prevent.
    for (const step of LITERAL_STEPS) {
      const declared = [...css.matchAll(new RegExp(`--color-${step}:([^;}]+)`, "g"))].map(
        (match) => match[1],
      );
      expect(declared, `--color-${step} is declared ${declared.length} times`).toHaveLength(2);
      expect(declared[0], `--color-${step}'s dark value was changed`).toBe(DARK_STEPS[step]);
      expect(declared[1], `--color-${step}'s second declaration is not the light one`).toBe(
        lightPalette.get(`--color-${step}`),
      );
    }
  });

  it("clears WCAG AA on each of the app's three light surfaces", () => {
    const surfaces = {
      canvas: token(lightTokens, "--color-canvas"),
      surface: token(lightTokens, "--color-surface"),
      raised: token(lightTokens, "--color-surface-raised"),
    };
    const measured: string[] = [];
    for (const step of LITERAL_STEPS) {
      const colour = fromHex(lightPalette.get(`--color-${step}`) ?? "#000000");
      for (const [name, surface] of Object.entries(surfaces)) {
        const ratio = contrast(colour, surface);
        measured.push(`${step} on ${name}: ${ratio.toFixed(2)}:1`);
        expect(
          ratio,
          `the light --color-${step} is ${ratio.toFixed(2)}:1 on ${name} (${toHex(surface)}) — under AA`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The numbers a reader of the report will look for, so a change to the palette
    // cannot quietly pass by moving them all at once.
    expect(measured.join("\n")).toContain("amber-300 on canvas: 6.79:1");
    expect(measured.join("\n")).toContain("blue-400 on canvas: 6.42:1");
    expect(measured.join("\n")).toContain("emerald-400 on raised: 4.99:1");
  });

  it("re-expresses the translucent steps at their dark-theme contrast", () => {
    const lightMuted = fromHex(lightTokens.get("--color-text-muted") ?? "#000000");
    const darkMuted = fromHex(darkTokens.get("--color-text-muted") ?? "#000000");
    const lightSurfaces = [
      fromHex(lightTokens.get("--color-canvas") ?? "#fafafa"),
      fromHex(lightTokens.get("--color-surface") ?? "#ffffff"),
      fromHex(lightTokens.get("--color-surface-raised") ?? "#f4f4f5"),
    ];
    const darkSurfaces = [
      fromHex(darkTokens.get("--color-canvas") ?? "#0a0a0b"),
      fromHex(darkTokens.get("--color-surface") ?? "#18181b"),
      fromHex(darkTokens.get("--color-surface-raised") ?? "#27272a"),
    ];

    // What the app writes, and the alpha the replica re-expresses it at — read from
    // the served stylesheet, not restated here.
    for (const appAlpha of [50, 60, 70]) {
      const found = faintStep(appAlpha);
      expect(
        found.length,
        `the light palette does not re-express text-text-muted/${appAlpha}`,
      ).toBeGreaterThan(0);
      const mix = found
        .map((rule) => rule.body.match(/color-mix\(in oklab, var\(--color-text-muted\) (\d+)%/))
        .find(Boolean);
      expect(mix, `text-text-muted/${appAlpha}'s override is not a mix of the muted token`).toBeTruthy();
      const lightAlpha = Number(mix?.[1]);
      expect(lightAlpha, `text-text-muted/${appAlpha} was not re-expressed`).toBeGreaterThan(appAlpha);

      const dark = Math.min(
        ...darkSurfaces.map((surface) => contrast(over(darkMuted, appAlpha / 100, surface), surface)),
      );
      const light = Math.min(
        ...lightSurfaces.map((surface) =>
          contrast(over(lightMuted, lightAlpha / 100, surface), surface),
        ),
      );

      expect(
        light,
        `text-text-muted/${appAlpha} is ${light.toFixed(2)}:1 in light against ` +
          `${dark.toFixed(2)}:1 in dark — the light step is weaker than the app's own`,
      ).toBeGreaterThanOrEqual(dark - 0.05);
    }
  });
});
