import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import {
  DESIGN_DOCUMENT,
  collectUsedValues,
  findOffScaleValues,
  matchesGlob,
  parseDesignDocument,
  parseFontFaces,
  parseFrameworkTheme,
  parseStylesheetTokens,
  verifyDeclaredSteps,
  verifyFontFallbacks,
  verifyThemeTokens,
  type ValueUsage,
} from "./designScale";
import { WWW_ROOT } from "./builtSite";

/**
 * The Declared Scale — `www/DESIGN.md` is the design authority, and this test
 * is the check behind it.
 *
 * It parses the document (it does not carry a copy of the scale), reads every
 * value the site's own sources write, and fails on any value the document does
 * not declare — naming the value and its `file:line`. Every doctored-input test
 * at the bottom proves the extractors actually catch an off-scale value, so a
 * clean run cannot be the extractor finding nothing.
 *
 * What it deliberately does not do is in `DESIGN.md`'s "What this check does not
 * police": it judges values, not structure, so a later redesign of the page
 * keeps passing as long as every value it writes is declared.
 */


const TEST_FILE = /\.test\.tsx?$/;
const SOURCE_EXTENSION = /\.(astro|ts|tsx|css)$/;
const require = createRequire(import.meta.url);

/** The stylesheet that declares the tokens, and the document that declares the scale. */
const DESIGN = readFileSync(join(WWW_ROOT, DESIGN_DOCUMENT), "utf8");
const GLOBAL_CSS = readFileSync(join(WWW_ROOT, "src/styles/global.css"), "utf8");
const LAYOUT = readFileSync(join(WWW_ROOT, "src/layouts/Layout.astro"), "utf8");
const FRAMEWORK_THEME = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");

const { scale, problems } = parseDesignDocument(DESIGN);
const stylesheet = parseStylesheetTokens(GLOBAL_CSS);
const framework = parseFrameworkTheme(FRAMEWORK_THEME);

interface SiteSource {
  /** Repo-relative, so a failure message names a file a reader can open. */
  path: string;
  text: string;
}

/**
 * Every file whose values the Declared Scale governs: the site's own source
 * (pages, layout, components, data and styles) plus the first-party script the
 * page ships. Third-party vendored bundles are not site design, and tests are
 * not the site.
 */
function siteSources(): SiteSource[] {
  const sources: SiteSource[] = [];

  const walk = (directory: string, accept: (name: string) => boolean): void => {
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const absolute = join(entry.parentPath, entry.name);
      const path = relative(WWW_ROOT, absolute).split("\\").join("/");
      if (!accept(path)) continue;
      sources.push({ path: `www/${path}`, text: readFileSync(absolute, "utf8") });
    }
  };

  walk(join(WWW_ROOT, "src"), (path) => SOURCE_EXTENSION.test(path) && !TEST_FILE.test(path));
  walk(join(WWW_ROOT, "public"), (path) => /\.js$/.test(path) && !path.startsWith("public/vendor/"));

  return sources.sort((a, b) => a.path.localeCompare(b.path));
}

const sources = siteSources();
const exemptFor = (source: SiteSource) =>
  scale.exempt.find((exemption) => matchesGlob(source.path.replace(/^www\//, ""), exemption.glob));
const governed = sources.filter((source) => exemptFor(source) === undefined);
const usages: ValueUsage[] = governed.flatMap(collectUsedValues);

describe("the design authority document", () => {
  it("declares every scale, exactly once", () => {
    expect(problems, `${DESIGN_DOCUMENT} does not parse as the design authority`).toEqual([]);
  });

  it("carries the eight sections the methodology expects", () => {
    const headings = [...DESIGN.matchAll(/^##\s+(.+)$/gm)].map((match) => match[1].trim().toLowerCase());
    const expected = [
      "overview",
      "colour",
      "typography",
      "layout",
      "elevation and depth",
      "shapes",
      "components",
      "do's and don'ts",
    ];
    for (const section of expected) {
      expect(headings, `${DESIGN_DOCUMENT} has no "${section}" section`).toContain(section);
    }
  });

  it("declares a type, spacing, radius, colour and motion scale", () => {
    expect(Object.keys(scale.typography.size).length).toBeGreaterThan(0);
    expect(Object.keys(scale.spacing.steps).length).toBeGreaterThan(0);
    expect(Object.keys(scale.radius).length).toBeGreaterThan(0);
    expect(Object.keys(scale.colour.themes.dark).length).toBeGreaterThan(0);
    expect(Object.keys(scale.colour.themes.light).length).toBeGreaterThan(0);
    expect(Object.keys(scale.motion.durations).length).toBeGreaterThan(0);
  });
});

describe("the declared scale is the scale the stylesheet and Tailwind render", () => {
  it("declares steps Tailwind actually renders, and @theme extensions for the rest", () => {
    expect(verifyDeclaredSteps(scale, framework, stylesheet.theme)).toEqual([]);
  });

  it("resolves both themes from the declared colour tokens", () => {
    // Includes: html.light changes exactly the properties the document declares,
    // so switching theme cannot change a value that was never written down.
    expect(verifyThemeTokens(scale, stylesheet)).toEqual([]);
  });

  it("gives the browser chrome the declared background, not a second copy of it", () => {
    const declared = scale.colour.themes.dark["--bg"];
    const meta = /<meta\s+name="theme-color"\s+content="([^"]+)"/.exec(LAYOUT);
    expect(meta, "Layout.astro no longer declares a theme-color meta tag").not.toBeNull();
    expect(meta?.[1]).toBe(declared);
  });
});

describe("the site uses only declared values", () => {
  it("reads the pages and the stylesheet, not an empty file list", () => {
    const paths = sources.map((source) => source.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        "www/src/pages/index.astro",
        "www/src/layouts/Layout.astro",
        "www/src/styles/global.css",
        "www/public/landing.js",
      ]),
    );
  });

  it("does not read third-party vendored bundles", () => {
    // `www/public/vendor/` is not site design: its values are not the site's.
    expect(sources.filter((source) => source.path.includes("/vendor/"))).toEqual([]);
  });

  it("only exempts paths that exist, each with a reason", () => {
    for (const exemption of scale.exempt) {
      const matched = sources.filter((source) => matchesGlob(source.path.replace(/^www\//, ""), exemption.glob));
      expect(matched.length, `the exempt path "${exemption.glob}" matches no site source`).toBeGreaterThan(0);
      expect(exemption.reason.length, `the exempt path "${exemption.glob}" has no reason`).toBeGreaterThan(20);
    }
  });

  it("exempts a declared path at any depth, not only at its first level", () => {
    // `**` is expanded before `*`, so a matcher that expands them in the wrong
    // order turns `src/components/hero/**` into one-level-only and a nested
    // replica module silently stops being exempt (or starts being exempt).
    expect(matchesGlob("src/components/hero/HomePanel.tsx", "src/components/hero/**")).toBe(true);
    expect(matchesGlob("src/components/hero/panels/HomePanel.tsx", "src/components/hero/**")).toBe(true);
    expect(matchesGlob("src/components/tour/TourIsland.tsx", "src/components/hero/**")).toBe(false);
    expect(matchesGlob("src/components/hero/panels/HomePanel.tsx", "src/components/**/HomePanel.tsx")).toBe(true);
  });

  it("finds values to judge, so a passing run is not a vacuous one", () => {
    expect(usages.length).toBeGreaterThan(100);
  });

  it("exercises every dimension of the scale", () => {
    const exercised = new Set(usages.map((usage) => usage.kind));
    for (const kind of [
      "type-size",
      "leading",
      "tracking",
      "font",
      "spacing",
      "radius",
      "measure",
      "stroke",
      "motion",
      "elevation",
      "colour",
      "token",
    ] as const) {
      expect(exercised, `no governed source exercises the ${kind} dimension, so it is unchecked`).toContain(kind);
    }
  });

  it("uses no type, spacing, radius, colour or motion value the document does not declare", () => {
    const found = findOffScaleValues(scale, usages);
    expect(
      found.map((problem) => problem.message),
      "a value outside the Declared Scale — declare it in www/DESIGN.md, or use a declared one",
    ).toEqual([]);
  });
});

describe("the declared fallback faces are the faces the stylesheet writes", () => {
  it("declares a metrically matched fallback for every web font", () => {
    // Three families, three fallback faces, each named in its own stack. A face
    // whose descriptors drifted from the document would be a font swap that
    // reflows again, which is exactly what these faces exist to prevent.
    expect(verifyFontFallbacks(scale, GLOBAL_CSS)).toEqual([]);
    expect(Object.keys(scale.fontFallbacks).sort()).toEqual([
      "Literata Fallback",
      "Outfit Fallback",
      "Space Mono Fallback",
    ]);
  });

  it("reads the faces it claims to check, with their descriptors", () => {
    const faces = parseFontFaces(GLOBAL_CSS);
    expect(faces.map((face) => face.family).sort()).toEqual([
      "Literata Fallback",
      "Outfit Fallback",
      "Space Mono Fallback",
    ]);
    const literata = faces.find((face) => face.family === "Literata Fallback");
    expect(literata?.locals).toEqual(["Georgia", "Times New Roman"]);
    expect(Object.keys(literata?.metrics ?? {}).sort()).toEqual([
      "ascent-override",
      "descent-override",
      "line-gap-override",
      "size-adjust",
    ]);
  });

  it("reports a fallback whose written metrics disagree with the document", () => {
    const doctored = GLOBAL_CSS.replace("size-adjust: 105.66%;", "size-adjust: 100%;");
    const found = verifyFontFallbacks(scale, doctored).join("\n");
    expect(found).toContain("size-adjust");
    expect(found).toContain("100%");
    expect(found).toContain("105.66%");
    expect(found).toContain("global.css:");
  });

  it("reports a fallback the stylesheet no longer writes", () => {
    const doctored = GLOBAL_CSS.replace(/@font-face \{\n  font-family: "Outfit Fallback";[\s\S]*?\n\}/, "");
    expect(verifyFontFallbacks(scale, doctored).join("\n")).toContain(
      'the stylesheet writes 0 @font-face rules for "Outfit Fallback"',
    );
  });

  it("reports a face that prefers a different local family, or the same ones in a different order", () => {
    const reordered = GLOBAL_CSS.replace(
      'src: local("Georgia"), local("Times New Roman")',
      'src: local("Times New Roman"), local("Georgia")',
    );
    expect(verifyFontFallbacks(scale, reordered).join("\n")).toContain("prefers");
  });

  it("reports a fallback the document declares but no stack names", () => {
    // A declared face nothing renders is a decision that quietly stopped
    // mattering; naming it in the stack is what makes the swap metric-matched.
    // (The stylesheet's own stack is held to the document by the theme check.)
    const lying = parseDesignDocument(DESIGN.replace('\\"Outfit Fallback\\", ', "")).scale;
    expect(verifyFontFallbacks(lying, GLOBAL_CSS).join("\n")).toContain("no font stack");
  });

  it("reports an @font-face the document does not declare", () => {
    const extra = `${GLOBAL_CSS}\n@font-face {\n  font-family: "Inter Fallback";\n  src: local("Arial");\n  size-adjust: 100%;\n}\n`;
    const found = verifyFontFallbacks(scale, extra).join("\n");
    expect(found).toContain("Inter Fallback");
    expect(found).toContain("does not declare");
  });

  /**
   * The line a failure names has to be the line the reader has to open. The
   * reported offset used to include the rule's leading newline, so every
   * `@font-face` was reported one line early, pointing at the blank line above
   * it — the right file, family and value, the wrong place.
   */
  const lineOf = (text: string, index: number): number => text.slice(0, index).split("\n").length;
  const lineText = (text: string, index: number): string => text.split("\n")[lineOf(text, index) - 1] ?? "";

  it("names the line an @font-face is written on", () => {
    const source = [
      ":root {",
      "  --x: 1px;",
      "}",
      "",
      "@font-face {",
      '  font-family: "Doctored Fallback";',
      '  src: local("Arial");',
      "}",
      "",
    ].join("\n");
    const [face] = parseFontFaces(source);
    expect(face, "the extractor found no @font-face").toBeDefined();
    expect(lineText(source, face.index).trim(), "the reported offset is on the wrong line").toBe(
      "@font-face {",
    );
  });

  it("points every real fallback face at its own @font-face line", () => {
    const faces = parseFontFaces(GLOBAL_CSS);
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) {
      expect(
        lineText(GLOBAL_CSS, face.index).trim(),
        `the reported line for "${face.family}" is not where its @font-face starts`,
      ).toBe("@font-face {");
    }
  });

  it("names the @font-face's own line in a failure message", () => {
    const doctored = GLOBAL_CSS.replace("size-adjust: 105.66%;", "size-adjust: 100%;");
    const message = verifyFontFallbacks(scale, doctored).find((problem) => problem.includes("size-adjust"));
    expect(message, "the drift in size-adjust is not reported").toBeDefined();
    const line = Number(/:(\d+) declares size-adjust/.exec(message ?? "")?.[1]);
    expect(line, `the message names no line: ${message}`).toBeGreaterThan(0);
    expect(
      GLOBAL_CSS.split("\n")[line - 1]?.trim(),
      `${message} points at the wrong line of global.css`,
    ).toBe("@font-face {");
  });

  it("reports a fallback block that leaves a descriptor out", () => {
    const doctored = DESIGN.replace('"line-gap-override": "0%"', '"line-gap-omitted": "0%"');
    const { problems: found } = parseDesignDocument(doctored);
    expect(found.join("\n")).toContain("line-gap-override");
  });
});

/**
 * The document and the stylesheet must not be able to disagree, and a
 * declaration that disappears must not read as "nothing to check".
 */
describe("the document cannot drift from the stylesheet or from Tailwind", () => {
  const copyScale = () => JSON.parse(JSON.stringify(scale)) as typeof scale;

  it("reports a declared step whose value Tailwind does not render", () => {
    const lying = copyScale();
    lying.typography.size.sm = "0.8125rem";
    const found = verifyDeclaredSteps(lying, framework, stylesheet.theme).join("\n");
    expect(found).toContain("--text-sm");
    expect(found).toContain("0.8125rem");
  });

  it("reports a declared step that is neither a Tailwind step nor an @theme extension", () => {
    const lying = copyScale();
    lying.measure.tiny = "13rem";
    expect(verifyDeclaredSteps(lying, framework, stylesheet.theme).join("\n")).toContain("--container-tiny");
  });

  it("reports an @theme extension the document does not declare", () => {
    const found = verifyDeclaredSteps(scale, framework, { ...stylesheet.theme, "--radius-card": "0.625rem" }).join("\n");
    expect(found).toContain("--radius-card");
  });

  it("reports a declared extension whose value disagrees with @theme", () => {
    const found = verifyDeclaredSteps(scale, framework, { ...stylesheet.theme, "--container-measure": "52rem" }).join("\n");
    expect(found).toContain("--container-measure");
    expect(found).toContain("52rem");
  });

  it("reports a declared spacing step that is off the spacing grid", () => {
    const lying = copyScale();
    lying.spacing.steps["9"] = "2.5rem";
    expect(verifyDeclaredSteps(lying, framework, stylesheet.theme).join("\n")).toContain("spacing step 9");
  });

  it("reports a theme that skips a declared token", () => {
    const doctored = {
      root: { ...stylesheet.root },
      light: { ...stylesheet.light },
      theme: stylesheet.theme,
    };
    delete doctored.root["--accent"];
    expect(verifyThemeTokens(scale, doctored).join("\n")).toContain("--accent");
  });

  it("reports a theme that introduces a value the document does not declare", () => {
    const doctored = {
      root: { ...stylesheet.root },
      light: { ...stylesheet.light, "--glow": "#ff0000" },
      theme: stylesheet.theme,
    };
    expect(verifyThemeTokens(scale, doctored).join("\n")).toContain("--glow");
  });

  it("reports a theme that changes a value the document declares once", () => {
    const doctored = {
      root: { ...stylesheet.root },
      light: { ...stylesheet.light, "--primary": "#00ff00" },
      theme: stylesheet.theme,
    };
    const found = verifyThemeTokens(scale, doctored).join("\n");
    expect(found).toContain("--primary");
    expect(found).toContain("#00ff00");
  });

  it("reports a stylesheet that declares a property the document does not", () => {
    const doctored = {
      root: { ...stylesheet.root, "--mystery": "1px" },
      light: { ...stylesheet.light },
      theme: stylesheet.theme,
    };
    expect(verifyThemeTokens(scale, doctored).join("\n")).toContain("--mystery");
  });

  it("does not read a renamed declaration block as an empty scale", () => {
    const { problems: found } = parseDesignDocument(DESIGN.replace('"scale": "colour"', '"scale": "palette"'));
    // Both the block and the scale it was meant to declare are reported, so a
    // moved block cannot silently stop being checked.
    expect(found.join("\n")).toContain('"palette"');
    expect(found.join("\n")).toContain("colour block");
  });
});

/**
 * The check must fail on an off-scale value. Each case is a snippet and the
 * value the extractor has to report, so a change that silences the extractor
 * (a regex that stops matching, a classifier that stops classifying) fails here
 * rather than quietly passing the page.
 */
describe("an off-scale value is caught, with its value and its location", () => {
  const cases: Array<{ name: string; path: string; text: string; kind: string; value: string; line: number }> = [
    {
      name: "an arbitrary type size in a class attribute",
      path: "www/src/pages/index.astro",
      text: `<header>\n  <p class="text-[13px]">label</p>\n</header>`,
      kind: "type-size",
      value: "13px",
      line: 2,
    },
    {
      name: "an arbitrary type size behind a variant",
      path: "www/src/pages/index.astro",
      text: `<h1 class="text-5xl md:text-[3.4rem]">title</h1>`,
      kind: "type-size",
      value: "54.4px",
      line: 1,
    },
    {
      name: "an arbitrary spacing step",
      path: "www/src/pages/index.astro",
      text: `<div class="p-[18px]">x</div>`,
      kind: "spacing",
      value: "18px",
      line: 1,
    },
    {
      name: "an arbitrary radius",
      path: "www/src/pages/index.astro",
      text: `<div class="rounded-[10px]">x</div>`,
      kind: "radius",
      value: "10px",
      line: 1,
    },
    {
      name: "an arbitrary measure",
      path: "www/src/pages/index.astro",
      text: `<div class="max-w-[813px]">x</div>`,
      kind: "measure",
      value: "813px",
      line: 1,
    },
    {
      name: "an arbitrary tracking value",
      path: "www/src/pages/index.astro",
      text: `<p class="tracking-[0.2em]">x</p>`,
      kind: "tracking",
      value: "0.2em",
      line: 1,
    },
    {
      name: "a motion duration outside the set",
      path: "www/src/pages/index.astro",
      text: `<nav class="duration-137">x</nav>`,
      kind: "motion",
      value: "137ms",
      line: 1,
    },
    {
      name: "a palette colour where a token belongs",
      path: "www/src/pages/index.astro",
      text: `<p class="text-amber-400">x</p>`,
      kind: "colour",
      value: "amber-400",
      line: 1,
    },
    {
      name: "a custom property the document does not declare",
      path: "www/src/pages/index.astro",
      text: `<p class="text-[var(--accent-secondary)]">x</p>`,
      kind: "token",
      value: "--accent-secondary",
      line: 1,
    },
    {
      name: "a spacing value in the stylesheet",
      path: "www/src/styles/global.css",
      text: `.card {\n  padding: 18px;\n}`,
      kind: "spacing",
      value: "18px",
      line: 2,
    },
    {
      name: "a colour literal in the stylesheet",
      path: "www/src/styles/global.css",
      text: `.card {\n  color: #ff00aa;\n}`,
      kind: "colour",
      value: "#ff00aa",
      line: 2,
    },
    {
      name: "a shadow written instead of a declared elevation token",
      path: "www/src/styles/global.css",
      text: `.card {\n  box-shadow: 0 4px 12px rgb(0 0 0 / 0.4);\n}`,
      kind: "elevation",
      value: "0 4px 12px rgb(0 0 0 / 0.4)",
      line: 2,
    },
    {
      name: "a spacing value inside a translate",
      path: "www/src/styles/global.css",
      text: `.card:hover {\n  transform: translateY(-3px);\n}`,
      kind: "spacing",
      value: "-3px",
      line: 2,
    },
    {
      name: "a font family the document does not declare",
      path: "www/src/styles/global.css",
      text: `.card {\n  font-family: Comic Sans MS;\n}`,
      kind: "font",
      value: "comic sans ms",
      line: 2,
    },
    {
      name: "an undeclared radius in the stylesheet",
      path: "www/src/styles/global.css",
      text: `.card {\n  border-radius: 7px;\n}`,
      kind: "radius",
      value: "7px",
      line: 2,
    },
  ];

  for (const testCase of cases) {
    it(`reports ${testCase.name}`, () => {
      const found = findOffScaleValues(scale, collectUsedValues({ path: testCase.path, text: testCase.text }));
      const match = found.find((problem) => problem.kind === testCase.kind && problem.value === testCase.value);

      expect(match, `expected ${testCase.value} to be reported; got ${JSON.stringify(found)}`).toBeDefined();
      // The message must name the value and where it is written, or a reader
      // cannot act on it.
      expect(match?.message).toContain(testCase.value);
      expect(match?.message).toContain(`${testCase.path}:${testCase.line}`);
    });
  }

  it("reports an arbitrary utility even when its pixels are a declared step", () => {
    // 12px is the declared `xs` step and 24px is step 6, but the markup names
    // steps (`text-xs`, `p-6`): restating the scale in brackets is how the same
    // "small label" ended up 11px here and 12px there.
    const found = findOffScaleValues(
      scale,
      collectUsedValues({ path: "www/src/pages/index.astro", text: `<p class="text-[12px] p-[24px]">x</p>` }),
    );
    expect(found.map((problem) => problem.value).sort()).toEqual(["12px", "24px"]);
    expect(found.every((problem) => problem.kind === "type-size" || problem.kind === "spacing")).toBe(true);
  });

  it("reads a colour literal in a data module, which is scanned as if it were CSS", () => {
    // The heuristic declaration scan is the only reason a data module's own
    // values are checkable at all, so it must keep catching them.
    const found = findOffScaleValues(
      scale,
      collectUsedValues({
        path: "www/src/data/faq.ts",
        text: `export const tag = {\n  colour: "#ff0000",\n};`,
      }),
    );
    expect(found.map((problem) => `${problem.kind} ${problem.value}`)).toEqual(["colour #ff0000"]);
  });

  it("reads a colour word as a colour when it is the value, not when it is prose", () => {
    // A data module is prose and data at once: `answer` holds a sentence, and a
    // colour word inside a sentence is vocabulary, not a value — the project's
    // own "AppImage black-window report" has to be writable (issue #62). A bare
    // colour word that *is* the value is still undesignated colour and is
    // reported, so the narrowing cannot hide a real one.
    const prose = findOffScaleValues(
      scale,
      collectUsedValues({
        path: "www/src/data/faq.ts",
        text: `export const item = {\n  answer: "the Fedora AppImage black-window report is still open",\n};`,
      }),
    );
    expect(prose).toEqual([]);

    const value = findOffScaleValues(
      scale,
      collectUsedValues({ path: "www/src/data/faq.ts", text: `export const tag = {\n  colour: "black",\n};` }),
    );
    expect(value.map((problem) => `${problem.kind} ${problem.value}`)).toEqual(["colour black"]);
  });

  it("reads a colour word anywhere inside a stylesheet value, which is CSS by construction", () => {
    // The narrowing is about prose in a scanned source, not about stylesheets:
    // a bare colour word in a shorthand is still an undesignated colour.
    const found = findOffScaleValues(
      scale,
      collectUsedValues({ path: "www/src/styles/global.css", text: `.card {\n  border: 1px solid black;\n}` }),
    );
    expect(found.map((problem) => `${problem.kind} ${problem.value}`)).toEqual(["colour black"]);
  });

  it("accepts the declared steps themselves", () => {
    const found = findOffScaleValues(
      scale,
      collectUsedValues({
        path: "www/src/pages/index.astro",
        text: `<div class="md:p-6 rounded-xl gap-2.5 max-w-3xl text-sm leading-relaxed tracking-tight">x</div>`,
      }),
    );
    expect(found).toEqual([]);
  });

  it("does not police values that are not scale values", () => {
    // Aspect ratios, grid templates, z-index and layout vocabulary are not
    // dimensions of the Declared Scale; the document says so.
    const found = findOffScaleValues(
      scale,
      collectUsedValues({
        path: "www/src/pages/index.astro",
        text: `<div class="aspect-[16/9] grid-cols-[1fr_2fr] z-50 flex items-center text-center">x</div>`,
      }),
    );
    expect(found).toEqual([]);
  });
});
