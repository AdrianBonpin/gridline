import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import {
  BUILD_OFFERS,
  BUILD_OFFER_STATES,
  BUILD_PLATFORM_ORDER,
  RELEASES_URL,
  buildOfferUrl,
  emphasisStatesByOffer,
  parseBuildOfferState,
  resolveBuildOffer,
  type BuildOfferId,
} from "./buildOffers";
import {
  BUILT_INDEX,
  BUILD_HINT,
  REQUIRE_BUILT_SITE,
  WWW_ROOT,
  builtPage,
  readBuiltPage,
} from "./builtSite";

/**
 * The site's download rule: **the site may emphasise a build, but it must
 * present every architecture and every package.**
 *
 * This replaced a guard in the desktop app's suite that forbade
 * `www/public/landing.js` from naming a macOS architecture at all
 * (`expect(landing).not.toContain("aarch64.dmg")`). That rule was true only
 * while the page refused to guess; the page now emphases the build the visitor
 * most likely wants, so the prohibition is gone while the property that made it
 * safe — nothing is ever hidden — is asserted here, where the site's own
 * content lives.
 *
 * The expected builds are written out as release facts, not read back from the
 * page, so the test fails if a rewrite drops one rather than agreeing with
 * whatever the page currently says. Every filename is matched by the part that
 * cannot be interpolated — the architecture and the extension — so a rewrite
 * that templates the version, moves the list into a data module, or renames the
 * section keeps passing as long as the offer is still complete.
 */

const SITE_SOURCE_DIR = join(WWW_ROOT, "src");
const LANDING_SCRIPT = join(WWW_ROOT, "public", "landing.js");

const TEST_FILE = /\.test\.tsx?$/;

/** Every non-test source file the site ships (Astro templates, TS, TSX). */
function siteSources(): { path: string; text: string }[] {
  return readdirSync(SITE_SOURCE_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => /\.(astro|ts|tsx)$/.test(path) && !TEST_FILE.test(path))
    .map((path) => ({
      path: path.slice(WWW_ROOT.length + 1),
      text: readFileSync(path, "utf8"),
    }));
}

const sources = siteSources();
/** The site's own source, joined — the page is judged as a whole, not per file. */
const siteContent = sources.map((source) => source.text).join("\n");

/** The release asset each build class is advertised as, by its stable part. */
const PRESENTED_BUILDS = [
  { label: "macOS Apple Silicon (.dmg)", tail: "_aarch64.dmg" },
  { label: "macOS Intel (.dmg)", tail: "_x64.dmg" },
  { label: "Windows x64 installer (.exe)", tail: "_x64-setup.exe" },
  { label: "Linux Debian/Ubuntu (.deb)", tail: "_amd64.deb" },
  { label: "Linux Fedora/RHEL (.rpm)", tail: "x86_64.rpm" },
  { label: "Linux AppImage", tail: "_amd64.AppImage" },
] as const;

/**
 * A release asset reference, with the version still interpolated. The extension
 * is deliberately not enumerated: a script naming a format the page never
 * offers (`.pkg`, `.msi`, …) has to fail, not slip past a whitelist.
 */
const RELEASE_ASSET = /Gridline[-_][A-Za-z0-9_{}$.-]*\.[A-Za-z0-9]+/g;

function buildsPresentedBy(sourcesUnderTest: { path: string; text: string }[], tail: string): string[] {
  return sourcesUnderTest.filter((source) => source.text.includes(tail)).map((source) => source.path);
}

describe("the landing page presents every build", () => {
  it.each(PRESENTED_BUILDS)("presents $label", ({ label, tail }) => {
    const presenting = buildsPresentedBy(sources, tail);

    expect(presenting, `${label} (${tail}) is not presented anywhere in www/src`).not.toHaveLength(0);
  });

  it("presents both macOS architectures, so emphasising one never traps the other", () => {
    const architectures = PRESENTED_BUILDS.filter((build) => build.tail.endsWith(".dmg"));
    expect(architectures.map((build) => build.tail)).toEqual(["_aarch64.dmg", "_x64.dmg"]);

    for (const { label, tail } of architectures) {
      expect(buildsPresentedBy(sources, tail), `${label} is missing`).not.toHaveLength(0);
    }
  });

  it("keeps the download section's Linux support copy traceable to #62", () => {
    // The Fedora AppImage black-window report stays named as open; "works on
    // every distro" is a claim the site is not allowed to make.
    expect(siteContent).toContain("issues/62");
    expect(siteContent.toLowerCase()).not.toContain("works on every distro");
  });
});

describe("the landing script may emphasise a build, never narrow the offer", () => {
  const landingScript = readFileSync(LANDING_SCRIPT, "utf8");

  it("only names release assets the page presents", () => {
    const named = landingScript.match(RELEASE_ASSET) ?? [];

    for (const asset of named) {
      const presented = PRESENTED_BUILDS.some((build) => asset.endsWith(build.tail));
      expect(
        presented,
        `landing.js names ${asset}, which is not a build the site presents — ` +
          `a script may link to an emphasised build, never to one the page does not offer`,
      ).toBe(true);
    }
  });

  it("forms no release URL or asset name of its own", () => {
    // The resolver (`lib/buildOffers.ts`) is the one place a release asset is
    // named, and `BuildOfferSection.astro` renders its answer into the markup —
    // including the URL the hero and nav buttons use. A script that spelled
    // `Gridline_<version>_x64-setup.exe` again would be a second place an asset
    // name is formed, and the first to drift when a filename changes.
    const code = landingScript
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .filter((line) => !/^\s*\/\//.test(line))
      .join("\n");
    expect(code, "landing.js spells a release asset name instead of reading the served link").not.toMatch(
      /Gridline[-_]/,
    );
    expect(code, "landing.js composes a release download path").not.toMatch(/\/download\/v/);
    expect(code, "landing.js restates the releases page URL instead of reading it").not.toContain(
      "github.com/AdrianBonpin/gridline/releases",
    );
  });

  it("reads the emphasis decision out of the served markup instead of keeping a second table", () => {
    // The resolver's answer is embedded in each offer's `data-emphasis-in` at
    // build time. A script that restated the decision table could disagree with
    // the page about which build is for which machine (and would drift the next
    // time an offer is added), so the resolved states live only in the markup.
    expect(landingScript).toContain("data-build-offer");
    expect(landingScript).toContain("data-emphasis-in");
    expect(landingScript).toContain("data-emphasised");
    // It recognises a platform (that is detection, not a decision) and nothing
    // further: no architecture, no package format, no resolved state.
    for (const state of BUILD_OFFER_STATES.filter((state) => state.includes(":"))) {
      expect(landingScript, `landing.js restates the resolver's \`${state}\` state`).not.toContain(
        `"${state}"`,
      );
    }
    for (const token of ["aarch64", "appimage", ".rpm", ".deb"]) {
      // Comments explain the decision; code must not carry it. Strip whole-line
      // comments (a URL in a string must survive), then look.
      const code = landingScript
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("\n")
        .filter((line) => !/^\s*\/\//.test(line))
        .join("\n");
      expect(code, `landing.js names the \`${token}\` choice instead of reading it`).not.toContain(token);
    }
  });
});

// --- the served section ----------------------------------------------------

/**
 * The built-HTML half of the contract: **the no-script page is the default
 * page.**
 *
 * These read `www/dist/index.html` — the artifact a visitor is served — and they
 * skip themselves on a checkout that has not built yet (a flow that must judge
 * the served output sets `GRIDLINE_REQUIRE_BUILT_SITE=1`, and then a missing
 * build is a failure).
 */
const required = REQUIRE_BUILT_SITE;
const built = builtPage();
const builtHtml = readBuiltPage();

/** The release version the page states. It is the one source the URLs are built from. */
const PAGE_SOURCE = readFileSync(join(WWW_ROOT, "src", "pages", "index.astro"), "utf8");
const RELEASE_VERSION = /const version = "([^"]+)"/.exec(PAGE_SOURCE)?.[1] ?? "";

interface ServedOffer {
  id: string;
  tag: string;
  href: string;
  /** The states the served markup says this offer is the emphasised one in. */
  states: string[];
}

/** Every build offer the served page renders, from its own attributes. */
function servedOffers(html: string): ServedOffer[] {
  return [...html.matchAll(/<a\b[^>]*\bdata-build-offer="([^"]+)"[^>]*>/g)].map((match) => ({
    id: match[1],
    tag: match[0],
    href: /\bhref="([^"]*)"/.exec(match[0])?.[1] ?? "",
    states: (/\bdata-emphasis-in="([^"]*)"/.exec(match[0])?.[1] ?? "").split(/\s+/).filter(Boolean),
  }));
}

/** The download section on its own, so a `aria-current` elsewhere cannot satisfy a check. */
function downloadSection(html: string): string {
  const start = html.indexOf('data-build-offer-section');
  expect(start, "the served page has no Build Offer section").toBeGreaterThan(-1);
  const end = html.indexOf('<section', start);
  return html.slice(start, end === -1 ? undefined : end);
}

describe.skipIf(!built && !required)("the served download section needs no script", () => {
  it("the production build exists", () => {
    expect(built, `${BUILT_INDEX} is missing: ${BUILD_HINT}`).toBe(true);
    expect(RELEASE_VERSION, "src/pages/index.astro has no `const version`").not.toBe("");
  });

  it("serves every offer as a versioned link of the current release", () => {
    const served = servedOffers(builtHtml);

    expect(served.map((offer) => offer.id).sort()).toEqual(BUILD_OFFERS.map((offer) => offer.id).sort());
    for (const offer of BUILD_OFFERS) {
      const rendered = served.find((candidate) => candidate.id === offer.id);
      expect(rendered, `${offer.id} is not served at all`).toBeDefined();
      expect(
        rendered?.href,
        `${offer.id} does not link to the v${RELEASE_VERSION} asset ` +
          `(a no-script visitor gets a versioned link, not a placeholder)`,
      ).toBe(buildOfferUrl(offer, RELEASE_VERSION));
    }
  });

  it("emphasises nothing in the markup a visitor receives", () => {
    // Emphasis is the script's addition. Served markup that already emphasised
    // an offer would make the equal-weight no-script page a special case, and
    // would survive as a stale highlight in a page whose script never ran.
    const section = downloadSection(builtHtml);
    expect(section, "the served section marks an offer as emphasised").not.toContain("data-emphasised");
    expect(section, "the served section marks a switch as current").not.toContain("aria-current");
    expect(section, "the served section carries a resolved visitor state").not.toContain(
      "data-build-offer-state",
    );
  });

  it("tags every offer with exactly the states the resolver emphasises it in", () => {
    const table = emphasisStatesByOffer();
    for (const rendered of servedOffers(builtHtml)) {
      const expected = table[rendered.id as BuildOfferId];
      expect(expected, `${rendered.id} is not a resolver offer`).toBeDefined();
      expect(
        [...rendered.states].sort(),
        `${rendered.id} is tagged with states the resolver does not give it — ` +
          "the script reads this attribute, so a wrong tag is a wrong emphasis",
      ).toEqual([...expected].sort());
    }
  });

  it("describes each state exactly as the resolver would, judged on the served tags", () => {
    // Independent of the attribute names: for every state, count the offers
    // whose served markup claims it, and compare with the resolver's answer.
    const served = servedOffers(builtHtml);
    for (const state of BUILD_OFFER_STATES) {
      const claiming = served
        .filter((offer) => offer.states.includes(state))
        .map((offer) => offer.id)
        .sort();
      const resolved = resolveBuildOffer(parseBuildOfferState(state));
      expect(claiming, `the served page disagrees with the resolver about \`${state}\``).toEqual(
        resolved.emphasised ? [resolved.emphasised] : [],
      );
    }
  });

  it("reaches every alternative in one control: the switches name served offers", () => {
    const section = downloadSection(builtHtml);
    const switches = [...section.matchAll(/<a\b[^>]*\bdata-build-choice="([^"]+)"[^>]*>/g)].map((match) => ({
      choice: match[1],
      href: /\bhref="#([^"]+)"/.exec(match[0])?.[1] ?? "",
    }));

    // The two Mac architectures, each reachable from the mac group...
    expect(switches.map((entry) => entry.choice).sort()).toEqual(["aarch64", "appimage", "deb", "rpm", "x64"]);
    // ... and every switch is an in-page link to the offer it names, so it works
    // with scripts blocked instead of being an inert control.
    for (const entry of switches) {
      expect(entry.href, `the ${entry.choice} switch does not name an offer`).not.toBe("");
      expect(section, `the ${entry.choice} switch points at an id the page does not serve`).toContain(
        `id="${entry.href}"`,
      );
    }
  });

  it("serves the URL the script links to as data, so the script need not know it", () => {
    // The nav and hero buttons follow the same resolver: a Windows visitor gets
    // the emphasised installer's own served `href`, and the states with no build
    // get this releases destination. Both are read, never re-derived.
    const section = downloadSection(builtHtml);
    expect(section, "the served section does not expose the releases destination").toContain(
      `data-releases-url="${RELEASES_URL}"`,
    );
    const windows = servedOffers(builtHtml).find((offer) => offer.id === "windows-x64");
    expect(windows?.href, "the Windows offer does not serve its own URL").toContain("/download/v");
  });

  it("gives a browser this page cannot identify a route to the releases page", () => {
    const section = downloadSection(builtHtml);
    expect(section, "the served section offers no releases-page link").toContain(`href="${RELEASES_URL}"`);
  });

  it("states the verified Linux reality, and names #62 as open", () => {
    const section = downloadSection(builtHtml).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

    // One build, verified on one distribution, repackaged: no certification
    // per distribution and no ARM build (AGENTS.md → Linux support claims).
    expect(section).toContain("Ubuntu 22.04");
    expect(section).toContain("glibc 2.35");
    expect(section).toContain("x86_64 only");
    expect(section).toContain("no ARM Linux build");
    expect(section).toContain("not certified per distribution");
    // Issue #62 is open, and the copy says so.
    expect(section).toContain("an open issue");
    // And the section states what it cannot know, rather than implying it can.
    expect(section).toContain("A browser cannot tell");
    expect(section.toLowerCase()).not.toContain("works on every distro");
    expect(section.toLowerCase()).not.toContain("any distribution is supported");
  });
});

// --- the served layout -------------------------------------------------------

/**
 * The section's *shape*, judged on the served markup: **one row per build, in
 * one list per platform, weighted alike.**
 *
 * The download section was three groups of equal-weight cards, which made a
 * visitor read nine-ish offers to find the file for their own machine. The
 * layout now is one list of rows per platform, and the one build a visitor's
 * platform names is *promoted* — moved to the top of its list, its platform to
 * the top of the section, and set as the page's single card. Promotion is the
 * script's work and nothing else: these assertions hold the other half of that
 * bargain, that the served page promotes nothing and still lists every build.
 */
describe.skipIf(!built && !required)("the served section is one list of builds per platform", () => {
  /** The name each platform group is headed with. */
  const PLATFORM_NAMES = { macos: "macOS", windows: "Windows", linux: "Linux" } as const;

  const dom = new JSDOM(builtHtml || "<!doctype html><html><body></body></html>");
  const document_ = dom.window.document;
  const section = document_.querySelector("[data-build-offer-section]");

  /** Every build offer the served page renders, as elements. */
  const rows = () => [...(section ? section.querySelectorAll("[data-build-offer]") : [])];
  const groups = () => [...(section ? section.querySelectorAll("[data-build-offer-group]") : [])];

  /** Attributes that describe *which* build this is, rather than how it weighs. */
  const IDENTITY_ATTRIBUTES = new Set([
    "id",
    "href",
    "class",
    "data-build-offer",
    "data-offer-platform",
    "data-emphasis-in",
  ]);

  it("renders every build as one list item in its own platform's list", () => {
    expect(section, "the served page has no Build Offer section").not.toBeNull();
    expect(rows(), "the served page does not render every build").toHaveLength(BUILD_OFFERS.length);

    for (const row of rows()) {
      const id = row.getAttribute("data-build-offer");
      expect(row.tagName, `${id} is not a link`).toBe("A");
      // A row, not a card in a grid: the link is the whole of one list item.
      expect(row.parentElement?.tagName, `${id} is not a list item`).toBe("LI");
      const list = row.parentElement?.parentElement;
      expect(list?.tagName, `${id} does not sit in a list`).toBe("UL");
      expect(list?.hasAttribute("data-build-offer-list"), `${id}'s list is not marked as one`).toBe(true);
      expect(row.parentElement?.querySelectorAll("a"), `${id} shares its row with another link`).toHaveLength(1);

      // The list belongs to the platform the offer belongs to.
      const group = list?.closest("[data-build-offer-group]");
      expect(group, `${id} is not inside a platform group`).not.toBeNull();
      expect(group?.getAttribute("data-build-offer-group"), `${id} is listed under another platform`).toBe(
        row.getAttribute("data-offer-platform"),
      );
    }
  });

  it("serves every build with the same markup, so none is served as the chosen one", () => {
    // Promotion is the page's script's work, and it has to be the *only* thing
    // that distinguishes one build from another: a served class, attribute or
    // wrapper that singled one out would be a highlight a no-script visitor
    // (and a visitor whose script failed) keeps forever.
    const classes = rows().map((row) => row.getAttribute("class"));
    expect(new Set(classes).size, `builds are served with different classes: ${classes.join(" | ")}`).toBe(1);

    const extras = new Set(
      rows().flatMap((row) =>
        [...row.attributes]
          .map((attribute) => attribute.name)
          // Astro's own style scoping tag is uniform across the section.
          .filter((name) => !IDENTITY_ATTRIBUTES.has(name) && !name.startsWith("data-astro-cid-")),
      ),
    );
    expect([...extras], "a build is served with an attribute the others do not carry").toEqual([]);

    for (const attribute of ["data-emphasised", "aria-current", "data-build-offer-state", "data-build-offer-detected"]) {
      expect(
        section?.querySelector(`[${attribute}]`),
        `the served section carries \`${attribute}\`, which only the script may set`,
      ).toBeNull();
    }
  });

  it("serves the platforms in their fixed order, each with a heading and its builds", () => {
    expect(groups().map((group) => group.getAttribute("data-build-offer-group"))).toEqual([
      ...BUILD_PLATFORM_ORDER,
    ]);

    for (const group of groups()) {
      const platform = group.getAttribute("data-build-offer-group");
      const offered = [...group.querySelectorAll("[data-build-offer]")].map((row) =>
        row.getAttribute("data-build-offer"),
      );
      expect(offered, `${platform} does not list exactly its own builds`).toEqual(
        BUILD_OFFERS.filter((offer) => offer.platform === platform).map((offer) => offer.id),
      );
      // Each platform is named, so the list beneath the promoted build says
      // whose files it holds.
      const heading = group.querySelector("h3");
      expect(heading, `${platform} has no heading`).not.toBeNull();
      expect((heading?.textContent ?? "").trim(), `${platform} is headed with another name`).toBe(
        PLATFORM_NAMES[platform as keyof typeof PLATFORM_NAMES],
      );
    }
  });

  it("names the builds a visitor has to choose between, in the group that owns them", () => {
    const textOf = (platform: string) =>
      (groups().find((group) => group.getAttribute("data-build-offer-group") === platform)?.textContent ?? "")
        .replace(/\s+/g, " ");

    // Both Mac architectures, named as the two that exist.
    expect(textOf("macos")).toContain("Apple Silicon");
    expect(textOf("macos")).toContain("Intel");
    expect(textOf("macos")).toContain("aarch64");
    expect(textOf("macos")).toContain("x64");

    // All three Linux packages, each named, so the .deb is first among equals
    // rather than the only one a visitor can find.
    expect(textOf("linux")).toContain(".deb");
    expect(textOf("linux")).toContain(".rpm");
    expect(textOf("linux")).toContain("AppImage");
  });

  it("names the choice in the switch: the two Mac chips, the three Linux formats", () => {
    const switchLabels = (platform: string) => {
      const group = groups().find((candidate) => candidate.getAttribute("data-build-offer-group") === platform);
      return [...(group?.querySelectorAll("[data-build-choice]") ?? [])].map((link) =>
        (link.textContent ?? "").trim(),
      );
    };

    // A Mac visitor chooses between the two chips that exist, by name.
    expect(switchLabels("macos")).toEqual(["Apple Silicon", "Intel"]);
    // A Linux visitor chooses between the three packages, by format: `.deb` is
    // first, and the `.rpm` and the AppImage are the same one control away.
    expect(switchLabels("linux")).toEqual([".deb", ".rpm", "AppImage"]);
    // Windows publishes one build, so it has nothing to switch between.
    expect(switchLabels("windows")).toEqual([]);
  });
});
