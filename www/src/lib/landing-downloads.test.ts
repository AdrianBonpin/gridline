import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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

const WWW_ROOT = fileURLToPath(new URL("../..", import.meta.url));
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
});
