import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BUILT_INDEX,
  BUILD_HINT,
  DIST,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";
import { matchesGlob, parseDesignDocument } from "./designScale";

/**
 * The themes-and-accents showcase: **a minor feature, and a CSS-only one.**
 *
 * The landing page never mentioned that the app is themeable. The maintainer
 * asked for that gap closed as a *minor* showcase — the themes and the ten
 * accent presets, visualised — and the page has 642 B of JavaScript budget left,
 * which another ticket needs. So this contract is the guarantee that the
 * showcase stays a picture made of markup and CSS:
 *
 * 1. **It ships no JavaScript at all.** No island, no inline script, no addition
 *    to `landing.js`. The picker is ten native radio inputs and a `<label>` each,
 *    so it works with scripts disabled — which is also the page's standing rule.
 * 2. **The values it shows are the app's real ones**, read from `desktop/src`
 *    rather than typed from memory: the ten presets in `AccentPicker.tsx` order,
 *    and the dark/light palettes from `desktop/src/index.css`. The app's default
 *    accent is `#2563EB` (blue) — the maintainer's own instance is violet because
 *    they picked a preset, so violet must never be presented as the default.
 * 3. **The app's palette stays in a bounded element.** The swatches and the three
 *    miniature app windows carry the application's values, so they live in
 *    `src/styles/app-preview.css`, which `www/DESIGN.md` declares exempt beside
 *    the Demo Replica's token layer. This file is what keeps that exemption
 *    narrow: nothing else may live there — no site token, no layout, no rule that
 *    escapes its own scope.
 * 4. **The controls are usable without sight of the colour.** A named radio
 *    group, keyboard operation (native radios), and a selected state drawn as a
 *    hairline ring plus a size change — never the swatch's hue alone.
 *
 * The artifact contracts read `www/dist` and skip themselves on a checkout that
 * has not built; `GRIDLINE_REQUIRE_BUILT_SITE=1` makes a missing build a failure,
 * the same shape as every other served-HTML contract in this suite.
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const builtIndexHtml = readBuiltPage();

/** The repository root, so the app's own source is the authority for the values. */
const REPO_ROOT = join(WWW_ROOT, "..");
const COMPONENT = join(WWW_ROOT, "src/components/sections/ThemeShowcase.astro");
const STYLESHEET = join(WWW_ROOT, "src/styles/app-preview.css");
const DESIGN_DOCUMENT = join(WWW_ROOT, "DESIGN.md");

const componentSource = existsSync(COMPONENT) ? readFileSync(COMPONENT, "utf8") : "";
const stylesheetSource = existsSync(STYLESHEET) ? readFileSync(STYLESHEET, "utf8") : "";

/** Every stylesheet the build emitted, as one string (the site ships one bundle). */
function servedCss(): string {
  const astro = join(DIST, "_astro");
  if (!existsSync(astro)) return "";
  return readdirSync(astro)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(join(astro, name), "utf8"))
    .join("\n");
}

/** The showcase's own markup, sliced out of the served page. */
function servedShowcase(): string {
  const start = builtIndexHtml.indexOf('data-showcase="themes"');
  if (start === -1) return "";
  const end = builtIndexHtml.indexOf("</section>", start);
  return end === -1 ? "" : builtIndexHtml.slice(start, end);
}

/* ------------------------------------------------------------------------- *
 * The app's real values, read from the desktop application
 * ------------------------------------------------------------------------- */

/** `ACCENT_PRESETS` from `desktop/src/components/ui/AccentPicker.tsx`, in order. */
function appAccentPresets(): string[] {
  const source = readFileSync(join(REPO_ROOT, "desktop/src/components/ui/AccentPicker.tsx"), "utf8");
  const block = /const ACCENT_PRESETS = \[([\s\S]*?)\]/.exec(source);
  expect(block, "desktop/src/components/ui/AccentPicker.tsx declares no ACCENT_PRESETS array").not.toBeNull();
  return [...block![1].matchAll(/"(#[0-9a-fA-F]{6})"/g)].map((match) => match[1].toUpperCase());
}

/** One `:root… { … }` (or `@theme { … }`) block from the app's stylesheet, as property → value. */
function appCssBlock(selector: RegExp): Record<string, string> {
  const css = readFileSync(join(REPO_ROOT, "desktop/src/index.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const match = selector.exec(css);
  expect(match, `desktop/src/index.css has no ${selector} block`).not.toBeNull();
  const body = css.slice(css.indexOf("{", match!.index) + 1, css.indexOf("}", match!.index));
  const declarations: Record<string, string> = {};
  for (const declaration of body.split(";")) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    const property = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (property.startsWith("--color-")) declarations[property] = value;
  }
  return declarations;
}

const APP_DARK = appCssBlock(/(^|\n)@theme\b/);
const APP_LIGHT = appCssBlock(/(^|\n):root\.light\b/);
const APP_PRESETS = appAccentPresets();

/** The app's default accent — the value its settings store starts on. */
function appDefaultAccent(): string {
  const schema = readFileSync(
    join(REPO_ROOT, "desktop/src-tauri/src/store/settings_schema.rs"),
    "utf8",
  );
  const entry = /key: "accent_color",[\s\S]*?default: "(#[0-9a-fA-F]{6})"/.exec(schema);
  expect(entry, "the settings schema declares no accent_color default").not.toBeNull();
  return entry![1].toUpperCase();
}

/**
 * The custom properties `src/styles/app-preview.css` declares in its base
 * `.app-palette` block — the palette itself, before any `:checked` override.
 */
function paletteTokens(): Array<{ property: string; value: string }> {
  const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
  const open = /\.app-palette\s*\{/.exec(css);
  if (!open) return [];
  const body = css.slice(open.index + open[0].length, css.indexOf("}", open.index));
  return [...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+)/g)].map((match) => ({
    property: match[1],
    value: match[2].trim(),
  }));
}

const rawToken = (name: string): string | undefined =>
  paletteTokens().find((declaration) => declaration.property === name)?.value;

/** A token's value, as written (hexes compared case-insensitively where it matters). */
const tokenValue = (name: string): string | undefined => rawToken(name)?.toUpperCase();

/** A token's colour, following `var(--…)` indirection to its own declarations. */
function resolvedToken(name: string): string | undefined {
  let value = rawToken(name);
  for (let hops = 0; hops < 4 && value; hops += 1) {
    const reference = /^var\((--[a-z0-9-]+)\)$/.exec(value.trim());
    if (!reference) break;
    value = rawToken(reference[1]);
  }
  return value?.toUpperCase();
}

/* ------------------------------------------------------------------------- *
 * The values it shows are the app's, not invented
 * ------------------------------------------------------------------------- */

describe("the showcase shows the application's real palette", () => {
  it("declares all ten accent presets, in the app's own order", () => {
    expect(APP_PRESETS, "the app's presets could not be read").toHaveLength(10);
    const declared = APP_PRESETS.map((_, index) => tokenValue(`--accent-${index + 1}`));
    expect(declared, "src/styles/app-preview.css does not declare the app's ten presets, in order").toEqual(
      APP_PRESETS,
    );
  });

  it("paints the previews with the app's own accent until a visitor picks one", () => {
    // The app's default is blue; the maintainer's violet is a user preference he
    // chose, never the product's identity.
    const defaultAccent = appDefaultAccent();
    expect(APP_PRESETS[0], "the app's own default accent is not its first preset").toBe(defaultAccent);
    expect(resolvedToken("--app-accent"), "the preview does not start on the app's default accent").toBe(
      defaultAccent,
    );
    const checked = /<input[^>]*id="showcase-accent-1"[^>]*\bchecked\b/.test(servedShowcase());
    expect(checked, "the first preset (the app's default) is not the served selection").toBe(true);
  });

  it("carries the app's dark palette, value for value", () => {
    for (const [property, value] of Object.entries(APP_DARK)) {
      if (property === "--color-accent" || property === "--color-accent-hover" || property === "--color-accent-muted") {
        continue; // the accent is the picker's, not a palette constant
      }
      const ours = tokenValue(property.replace("--color-", "--app-").concat("-dark"));
      expect(ours, `the dark preview does not carry the app's ${property} (${value})`).toBe(value.toUpperCase());
    }
  });

  it("carries the app's light palette, value for value", () => {
    for (const [property, value] of Object.entries(APP_LIGHT)) {
      if (property.startsWith("--color-accent")) continue;
      const ours = tokenValue(property.replace("--color-", "--app-").concat("-light"));
      expect(ours, `the light preview does not carry the app's ${property} (${value})`).toBe(value.toUpperCase());
    }
  });

  it("ships both palettes and every preset in the served stylesheet", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const css = servedCss();
    expect(css, "the build emitted no stylesheet").not.toBe("");
    const shipped = new Set(
      [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((match) => {
        // Lightning CSS minifies `#ffffff` to `#fff`, so the served form is
        // compared expanded rather than as written.
        const written = match[0].slice(1);
        const expanded =
          written.length === 3 || written.length === 4
            ? written
                .split("")
                .map((character) => character + character)
                .join("")
            : written;
        return `#${expanded.slice(0, 6).toUpperCase()}`;
      }),
    );
    for (const [property, value] of Object.entries({ ...APP_DARK, ...APP_LIGHT })) {
      if (property.startsWith("--color-accent")) continue;
      expect(shipped.has(value.toUpperCase()), `${value} (${property}) never reaches the served stylesheet`).toBe(
        true,
      );
    }
    for (const preset of APP_PRESETS) {
      expect(shipped.has(preset), `the preset ${preset} never reaches the served stylesheet`).toBe(true);
    }
  });
});

/* ------------------------------------------------------------------------- *
 * It is delivered as markup and CSS, with no JavaScript anywhere
 * ------------------------------------------------------------------------- */

describe("the showcase adds no JavaScript", () => {
  it("its component is a template and a stylesheet reference only", () => {
    expect(componentSource, "the showcase component is missing").not.toBe("");
    for (const construct of [
      { pattern: /<script\b/i, what: "a <script> element" },
      { pattern: /\bclient:[a-z]/i, what: "a hydration directive" },
      { pattern: /\bis:inline\b/i, what: "an inline script directive" },
      { pattern: /\bon(?:click|change|input|submit)=/i, what: "an inline event handler" },
      { pattern: /addEventListener|querySelector|document\./i, what: "a DOM script" },
    ]) {
      expect(construct.pattern.test(componentSource), `ThemeShowcase.astro carries ${construct.what}`).toBe(false);
    }
    expect(/\bimport\b[^;]*\bfrom\b/.test(componentSource.replace(/<!--[\s\S]*?-->/g, "")), "the showcase imports a module").toBe(
      false,
    );
  });

  it("its stylesheet paints colour and nothing else", () => {
    // The exemption `www/DESIGN.md` declares is for the *application's palette*
    // inside a bounded element. Layout, spacing, radii and motion are site
    // decisions and belong in the governed markup, so they may not appear here.
    const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css, "src/styles/app-preview.css is missing").not.toBe("");
    for (const match of css.matchAll(/(^|[{};]\s*)([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const property = match[2].trim();
      const value = match[3].trim();
      if (property.startsWith("--")) continue;
      expect(
        ["background-color"],
        `app-preview.css writes ${property}: ${value}; the exemption is for paint only`,
      ).toContain(property);
      expect(value, `app-preview.css writes ${property}: ${value}, which is not one of its own tokens`).toMatch(
        /^var\(--[a-z0-9-]+\)$/,
      );
    }
    const declared = new Set(paletteTokens().map((declaration) => declaration.property));
    for (const name of declared) {
      expect(
        /^--(?:accent-\d+|app-)/.test(name),
        `app-preview.css declares ${name}, which is outside the application's palette namespace`,
      ).toBe(true);
    }
  });

  it("every selector it writes stays inside its own scope", () => {
    const css = stylesheetSource.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{/g)) {
      const selectorList = match[2].trim();
      if (!selectorList || selectorList.startsWith("@")) continue;
      for (const selector of selectorList.split(",")) {
        expect(
          /^\.(?:app-palette|app-mock)(?:$|[^a-z0-9])/.test(selector.trim()),
          `app-preview.css styles ${selector.trim()}, which is outside the showcase's scope — ` +
            `the exemption must not reach site chrome`,
        ).toBe(true);
      }
    }
  });

  it("ships every preset and no foreign hex, so the exemption cannot grow", () => {
    const allowed = new Set<string>([...APP_PRESETS, ...Object.values(APP_DARK), ...Object.values(APP_LIGHT)]);
    const written = [...stylesheetSource.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((match) => match[0].toUpperCase());
    expect(written.length, "app-preview.css declares no colour at all").toBeGreaterThan(0);
    for (const hex of written) {
      expect(allowed.has(hex), `app-preview.css writes ${hex}, which is not a value the application declares`).toBe(
        true,
      );
    }
  });

  it("is the exemption www/DESIGN.md declares, and only that", () => {
    const { scale } = parseDesignDocument(readFileSync(DESIGN_DOCUMENT, "utf8"));
    const exemption = scale.exempt.find((entry) => matchesGlob("src/styles/app-preview.css", entry.glob));
    expect(
      exemption,
      "www/DESIGN.md does not exempt src/styles/app-preview.css, so the palette it carries would be judged " +
        "against the website's scale instead of the application's",
    ).toBeDefined();
    expect(exemption!.reason.length, "the exemption carries no reason").toBeGreaterThan(80);
  });

  it("served the page without a script tag or an island in the showcase", () => {
    if (!built) {
      expect(required, BUILD_HINT).toBe(false);
      return;
    }
    const section = servedShowcase();
    expect(section, "the served page carries no themes showcase").not.toBe("");
    expect(section).not.toMatch(/<script\b/i);
    expect(section).not.toMatch(/astro-island/i);
  });
});

/* ------------------------------------------------------------------------- *
 * What a visitor gets: every preset, every theme, and a usable control
 * ------------------------------------------------------------------------- */

describe.skipIf(!built && !required)("the served showcase", () => {
  it("serves all ten accents, in order, as text a screen reader can read", () => {
    const section = servedShowcase();
    const positions = APP_PRESETS.map((preset) => section.indexOf(preset));
    for (const [index, at] of positions.entries()) {
      expect(at, `the served showcase never names the preset ${APP_PRESETS[index]}`).toBeGreaterThan(-1);
    }
    expect([...positions].sort((a, b) => a - b), "the presets are not served in the app's order").toEqual(positions);
  });

  it("serves the three themes, each as a miniature of the app window", () => {
    const section = servedShowcase();
    const captions = [...section.matchAll(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/g)].map((match) =>
      match[1].replace(/<[^>]+>/g, "").trim(),
    );
    expect(captions, "the served showcase does not name the three themes").toEqual(["Dark", "Light", "System"]);
    for (const theme of ["dark", "light", "system"]) {
      expect(section, `the served showcase carries no ${theme} window`).toContain(`app-mock--${theme}`);
    }
  });

  it("hides the miniature windows from the accessibility tree, and names them outside it", () => {
    const section = servedShowcase();
    const mocks = [...section.matchAll(/<div[^>]*class="[^"]*\bapp-mock\b[^"]*"[^>]*>/g)].map((match) => match[0]);
    expect(mocks.length, "the served showcase carries no miniature window").toBeGreaterThanOrEqual(3);
    for (const mock of mocks) {
      expect(mock, `a miniature window is exposed to the accessibility tree: ${mock}`).toContain('aria-hidden="true"');
    }
  });

  it("groups the accent picker under one label, and names every option", () => {
    const section = servedShowcase();
    expect(section, "the accent picker is not a fieldset").toMatch(/<fieldset\b/);
    const legend = /<legend[^>]*>([\s\S]*?)<\/legend>/.exec(section);
    expect(legend, "the accent fieldset carries no legend").not.toBeNull();
    expect(legend![1].replace(/<[^>]+>/g, "").trim()).toBe("Accent");

    const inputs = [...section.matchAll(/<input\b[^>]*>/g)].map((match) => match[0]);
    expect(inputs, "the showcase serves no accent control at all").toHaveLength(APP_PRESETS.length);
    const names = new Set<string>();
    const ids: string[] = [];
    for (const input of inputs) {
      expect(input, "an accent control is not a radio, so it cannot be operated as a group").toMatch(/type="radio"/);
      const name = /name="([^"]+)"/.exec(input)?.[1];
      const id = /id="([^"]+)"/.exec(input)?.[1];
      expect(name, `an accent control has no group name: ${input}`).toBeDefined();
      expect(id, `an accent control has no id for its label to point at: ${input}`).toBeDefined();
      names.add(name!);
      ids.push(id!);
    }
    expect(names.size, "the accent controls are not one radio group").toBe(1);
    expect(ids, "the accent controls do not serve one option per preset").toEqual(
      APP_PRESETS.map((_, index) => `showcase-accent-${index + 1}`),
    );

    for (const [index, id] of ids.entries()) {
      const label = new RegExp(`<label[^>]*for="${id}"[^>]*>([\\s\\S]*?)</label>`).exec(section);
      expect(label, `no <label for="${id}"> — the control has no accessible name`).not.toBeNull();
      expect(
        label![1].replace(/<[^>]+>/g, "").trim(),
        `the label for ${id} does not name its preset`,
      ).toBe(APP_PRESETS[index]);
    }
  });

  it("keeps the controls focusable: visually hidden, never display:none", () => {
    const section = servedShowcase();
    for (const input of [...section.matchAll(/<input\b[^>]*>/g)].map((match) => match[0])) {
      const classes = /class="([^"]*)"/.exec(input)?.[1]?.split(/\s+/) ?? [];
      expect(classes, `an accent control is removed from the page instead of being visually hidden: ${input}`).toContain(
        "sr-only",
      );
      expect(classes, `an accent control is display:none, so it cannot be focused: ${input}`).not.toContain("hidden");
      expect(input, `an accent control is taken out of the tab order: ${input}`).not.toMatch(/tabindex="-/);
    }
  });

  it("marks the selection with a ring and a size change, not with the swatch's colour", () => {
    const css = servedCss().replace(/\s+/g, " ");
    const checked = /input:checked\s*\+\s*label[^{]*\{([^}]*)\}/.exec(css);
    expect(checked, "the served stylesheet has no rule for the checked accent, so the selection draws nothing").not.toBeNull();
    expect(checked![1], "the selected accent is marked by nothing but its fill").toMatch(/outline: ?1px solid var\(--text\)/);
    expect(checked![1], "the selected accent does not also change shape, so the cue is colour-only").toMatch(
      /transform: ?scale\(/,
    );

    const focus = /input:focus-visible\s*\+\s*label[^{]*\{([^}]*)\}/.exec(css);
    expect(focus, "the served stylesheet draws nothing for a keyboard-focused accent swatch").not.toBeNull();
    expect(focus![1], "the focus ring is not drawn from the site's own tokens").toMatch(/var\(--text\)/);
    expect(
      /(?:outline|border-color):/.test(focus![1]),
      "the focus state draws nothing",
    ).toBe(true);
    // Selected and focused are two different marks, so a keyboard visitor can tell
    // "the one I chose" from "the one I am on".
    expect(focus![1], "focus and selection are marked the same way").not.toBe(checked![1]);
  });

  it("names the accent the app starts on, so the default is stated rather than implied", () => {
    const section = servedShowcase();
    expect(section, "the showcase does not say which accent the app starts on").toContain(appDefaultAccent());
    // Exactly one option is served checked, and it is the app's default — never
    // the maintainer's own preset (violet), which is a choice, not the product.
    const checked = section.match(/<input\b[^>]*\bchecked\b[^>]*>/g) ?? [];
    expect(checked, "the served picker has no selection at all").toHaveLength(1);
    expect(checked[0], "the served picker starts on a preset the app does not default to").toContain(
      appDefaultAccent(),
    );
  });

  it("reads as supporting detail beside the features, not as a second hero", () => {
    // The request was explicitly a *minor* feature. It is not a full-width
    // section of its own: no `py-20 md:py-28` section band, and its heading is a
    // section-detail <h3>, not a page-level claim.
    const source = componentSource;
    expect(source, "the showcase opened a full page section of its own").not.toMatch(/class="section-animate[^"]*py-20/);
    expect(source, "the showcase's heading is not a detail heading below the Features section").toMatch(
      /<h3[^>]*id="themes-heading"/,
    );
    const section = servedShowcase();
    expect(section, "the showcase does not point at its own heading").toContain('aria-labelledby="themes-heading"');
  });
});

describe.skipIf(!built && !required)("the landing page still composes the showcase", () => {
  it("serves it exactly once, between the features and the timeline", () => {
    expect((builtIndexHtml.match(/data-showcase="themes"/g) ?? []).length).toBe(1);
    const showcase = builtIndexHtml.indexOf('data-showcase="themes"');
    const features = builtIndexHtml.indexOf('id="features"');
    const timeline = builtIndexHtml.indexOf('id="timeline"');
    expect(features, "the features section is not served").toBeGreaterThan(-1);
    expect(showcase, "the showcase is not served").toBeGreaterThan(features);
    if (timeline > -1) expect(showcase, "the showcase is not next to the features detail").toBeLessThan(timeline);
    expect(BUILT_INDEX.endsWith("index.html")).toBe(true);
  });
});
